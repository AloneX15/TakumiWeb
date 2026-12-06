import { and, count, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import { renderSVG } from 'uqr';
import { db } from '../db';
import { loginChallenges, recoveryCodes, users } from '../db/schema';
import { open, seal } from './secret-box';
import { generateRecoveryCode, generateSecret, hashRecoveryCode, isTotpCode, otpauthUri, verifyTotp } from './totp';

/**
 * Two-factor authentication: setup, verification, recovery codes, admin reset and the short-lived challenges that
 * sit between a correct password and the second factor on the website.
 */

export const RECOVERY_CODE_COUNT = 10;
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const CHALLENGE_MAX_ATTEMPTS = 5;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function twoFactorStatus(userId: string) {
  const [row] = await db.select({ enabledAt: users.totpEnabledAt }).from(users).where(eq(users.id, userId));
  const [{ remaining }] = await db
    .select({ remaining: count() })
    .from(recoveryCodes)
    .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)));
  return { enabled: !!row?.enabledAt, enabledAt: row?.enabledAt ?? null, remainingCodes: remaining };
}

/**
 * The secret the user is about to add to their app: the pending one if there is one (reloading the page must not
 * invalidate a QR code already scanned), otherwise a new one. Null when 2FA is already on.
 */
export async function pendingSetup(userId: string, username: string) {
  const [row] = await db
    .select({ secret: users.totpSecret, enabledAt: users.totpEnabledAt })
    .from(users)
    .where(eq(users.id, userId));
  if (!row || row.enabledAt) return null;
  let secret: string | null = null;
  if (row.secret) {
    try {
      secret = open(row.secret, userId);
    } catch {
      // Sealed with another key: start again.
    }
  }
  if (!secret) {
    secret = generateSecret();
    await db
      .update(users)
      .set({ totpSecret: seal(secret, userId), totpLastStep: null })
      .where(and(eq(users.id, userId), isNull(users.totpEnabledAt)));
  }
  const uri = otpauthUri(username, secret);
  return { secret, uri, qrSvg: renderSVG(uri, { border: 2 }) };
}

/** Turns 2FA on once the user proves their app works. Returns the recovery codes (shown once), or null. */
export async function confirmSetup(userId: string, code: string): Promise<string[] | null> {
  const [row] = await db
    .select({ secret: users.totpSecret, enabledAt: users.totpEnabledAt })
    .from(users)
    .where(eq(users.id, userId));
  if (!row?.secret || row.enabledAt) return null;
  const step = verifyTotp(open(row.secret, userId), code, Date.now());
  if (step === null) return null;
  return db.transaction(async (tx) => {
    const enabled = await tx
      .update(users)
      .set({ totpEnabledAt: new Date(), totpLastStep: step })
      .where(and(eq(users.id, userId), isNull(users.totpEnabledAt)))
      .returning({ id: users.id });
    if (!enabled.length) return null;
    return replaceRecoveryCodes(tx, userId);
  });
}

async function replaceRecoveryCodes(tx: Transaction, userId: string) {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, generateRecoveryCode);
  await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  await tx.insert(recoveryCodes).values(codes.map((code) => ({ userId, codeHash: hashRecoveryCode(code) })));
  return codes;
}

export async function regenerateRecoveryCodes(userId: string) {
  return db.transaction((tx) => replaceRecoveryCodes(tx, userId));
}

export type SecondFactor = 'totp' | 'recovery';

/**
 * Checks a code from the authenticator app or a recovery code. Each one works once: a TOTP code (or an older one)
 * cannot be replayed, and a recovery code is marked used. Both updates are atomic, so two requests racing with the
 * same code cannot both succeed.
 */
export async function verifySecondFactor(userId: string, input: string): Promise<SecondFactor | null> {
  if (isTotpCode(input)) {
    const [row] = await db
      .select({ secret: users.totpSecret, enabledAt: users.totpEnabledAt })
      .from(users)
      .where(eq(users.id, userId));
    if (!row?.secret || !row.enabledAt) return null;
    let secret: string;
    try {
      secret = open(row.secret, userId);
    } catch {
      return null;
    }
    const step = verifyTotp(secret, input, Date.now());
    if (step === null) return null;
    const accepted = await db
      .update(users)
      .set({ totpLastStep: step })
      .where(and(eq(users.id, userId), or(isNull(users.totpLastStep), lt(users.totpLastStep, step))))
      .returning({ id: users.id });
    return accepted.length ? 'totp' : null;
  }
  const used = await db
    .update(recoveryCodes)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(recoveryCodes.userId, userId),
        eq(recoveryCodes.codeHash, hashRecoveryCode(input)),
        isNull(recoveryCodes.usedAt),
      ),
    )
    .returning({ id: recoveryCodes.id });
  return used.length ? 'recovery' : null;
}

/** Turns 2FA off: by the user (after checking their password and a code) or by an admin who unlocks the account. */
export async function disableTwoFactor(userId: string) {
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ totpSecret: null, totpEnabledAt: null, totpLastStep: null })
      .where(eq(users.id, userId));
    await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
    await tx.delete(loginChallenges).where(eq(loginChallenges.userId, userId));
  });
}

// Sign-in challenges (website) ----------------------------------------------------------------------------------------

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function createChallenge(userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
  await db.insert(loginChallenges).values({ id: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

/** The user of a challenge that is still valid (not expired, attempts left), or null. */
export async function challengeUser(token: string | undefined) {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select({ userId: loginChallenges.userId })
    .from(loginChallenges)
    .where(
      and(
        eq(loginChallenges.id, hashToken(token)),
        gt(loginChallenges.expiresAt, new Date()),
        lt(loginChallenges.attempts, CHALLENGE_MAX_ATTEMPTS),
      ),
    );
  return row?.userId ?? null;
}

export async function failChallenge(token: string) {
  await db
    .update(loginChallenges)
    .set({ attempts: sql`${loginChallenges.attempts} + 1` })
    .where(eq(loginChallenges.id, hashToken(token)));
}

export async function deleteChallenge(token: string) {
  await db.delete(loginChallenges).where(eq(loginChallenges.id, hashToken(token)));
}

export async function purgeExpiredChallenges() {
  await db.delete(loginChallenges).where(lt(loginChallenges.expiresAt, new Date()));
}
