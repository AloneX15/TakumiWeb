import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import { localizePath, type Locale } from '$lib/i18n/core';
import { hashPassword } from '../auth';
import { db } from '../db';
import { describeDbError } from '../db/errors';
import { emailTokens, loginChallenges, sessions, users, type EmailTokenPurpose } from '../db/schema';
import { verificationLimiter } from '../rate-limit';
import { accountEmail } from './messages';
import { emailEnabled, sendEmail } from './send';

/**
 * Links sent by e-mail: confirm the address and reset a forgotten password. Opening a link changes nothing (mail
 * scanners open them too); the page it leads to asks for a click or the new password.
 */

const HOUR = 60 * 60 * 1000;
const LIFETIME: Record<EmailTokenPurpose, number> = { verify_email: 24 * HOUR, reset_password: HOUR };
const PATHS: Record<EmailTokenPurpose, string> = { verify_email: '/verificar-correo', reset_password: '/recuperar' };

type Executor = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete'>;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

async function sendLink(
  purpose: EmailTokenPurpose,
  user: { id: string; username: string; email: string },
  origin: string,
  locale: Locale,
) {
  const token = randomBytes(32).toString('base64url');
  await db.insert(emailTokens).values({
    id: hashToken(token),
    userId: user.id,
    purpose,
    email: user.email,
    expiresAt: new Date(Date.now() + LIFETIME[purpose]),
  });
  const link = origin + localizePath(`${PATHS[purpose]}/${token}`, locale);
  return sendEmail(accountEmail(purpose, locale, user.email, user.username, link));
}

const validToken = (token: string, purpose: EmailTokenPurpose) =>
  and(eq(emailTokens.id, hashToken(token)), eq(emailTokens.purpose, purpose), gt(emailTokens.expiresAt, new Date()));

/** Whether a link still works, without using it up. */
export async function isLinkValid(token: string, purpose: EmailTokenPurpose): Promise<boolean> {
  if (token.length > 100) return false;
  const [row] = await db.select({ id: emailTokens.id }).from(emailTokens).where(validToken(token, purpose)).limit(1);
  return !!row;
}

// Confirming the address ----------------------------------------------------------------------------------------------

export type VerificationResult = 'sent' | 'already' | 'limited' | 'failed';

export async function sendVerification(userId: string, origin: string, locale: Locale): Promise<VerificationResult> {
  if (!emailEnabled()) return 'failed';
  const [user] = await db
    .select({ id: users.id, username: users.username, email: users.email, verifiedAt: users.emailVerifiedAt })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) return 'failed';
  if (user.verifiedAt) return 'already';
  if (!verificationLimiter.take(userId)) return 'limited';
  return (await sendLink('verify_email', user, origin, locale)) ? 'sent' : 'failed';
}

export function sendVerificationInBackground(userId: string, origin: string, locale: Locale) {
  sendVerification(userId, origin, locale).catch(logFailure);
}

export async function confirmEmail(token: string): Promise<boolean> {
  if (token.length > 100) return false;
  return db.transaction(async (tx) => {
    const [used] = await tx.delete(emailTokens).where(validToken(token, 'verify_email')).returning();
    if (!used) return false;
    const updated = await tx
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(and(eq(users.id, used.userId), eq(users.email, used.email)))
      .returning({ id: users.id });
    return updated.length > 0;
  });
}

/** What to store with a new address: it has to be confirmed again, and links sent to the old one stop working. */
export async function changeEmail(tx: Executor, userId: string, email: string) {
  await tx.update(users).set({ email, emailVerifiedAt: null }).where(eq(users.id, userId));
  await tx.delete(emailTokens).where(eq(emailTokens.userId, userId));
}

// Forgotten password --------------------------------------------------------------------------------------------------

async function sendPasswordReset(email: string, origin: string, locale: Locale) {
  const [user] = await db
    .select({ id: users.id, username: users.username, email: users.email })
    .from(users)
    .where(and(eq(users.email, email), isNull(users.bannedAt), isNull(users.deletionRequestedAt)));
  if (user) await sendLink('reset_password', user, origin, locale);
}

/** Not awaited by the page: how long the answer takes must not reveal whether the e-mail has an account. */
export function sendPasswordResetInBackground(email: string, origin: string, locale: Locale) {
  sendPasswordReset(email, origin, locale).catch(logFailure);
}

/**
 * Sets the new password and signs the account out everywhere. It does not sign in: the user goes through the
 * sign-in page, so an account with 2FA still needs its second factor.
 */
export async function resetPassword(token: string, password: string): Promise<boolean> {
  // Checked before hashing, so requests with made-up links do not cost an Argon2 hash.
  if (!(await isLinkValid(token, 'reset_password'))) return false;
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [used] = await tx.delete(emailTokens).where(validToken(token, 'reset_password')).returning();
    if (!used) return false;
    const [user] = await tx
      .update(users)
      // Receiving the link proves the address too.
      .set({ passwordHash, emailVerifiedAt: new Date() })
      .where(
        and(
          eq(users.id, used.userId),
          eq(users.email, used.email),
          isNull(users.bannedAt),
          isNull(users.deletionRequestedAt),
        ),
      )
      .returning({ id: users.id });
    if (!user) return false;
    await tx.delete(emailTokens).where(eq(emailTokens.userId, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    // A sign-in half-way (old password accepted, second factor pending) must start again.
    await tx.delete(loginChallenges).where(eq(loginChallenges.userId, user.id));
    return true;
  });
}

/** After the password changes some other way, reset links already sent must not change it again. */
export async function dropResetLinks(userId: string) {
  await db.delete(emailTokens).where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, 'reset_password')));
}

// ---------------------------------------------------------------------------------------------------------------------

export async function purgeExpiredEmailTokens() {
  await db.delete(emailTokens).where(lt(emailTokens.expiresAt, new Date()));
}

function logFailure(error: unknown) {
  console.error(`[takumi] No se pudo preparar un correo: ${describeDbError(error)}`);
}
