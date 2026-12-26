import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { eq } from 'drizzle-orm';
import { checkEmail, checkPassword, checkUsername } from '$lib/validation';
import { hashPassword, purgeExpiredSessions } from './auth';
import { db, runMigrations } from './db';
import { users } from './db/schema';
import { purgeExpiredTickets } from './instances/gate';
import { purgeDeletedAccounts } from './account-deletion';
import { purgeExpiredEmailTokens } from './email/account';
import { purgeExpiredGameTokens } from './game-tokens';
import { purgeOrphanTextures } from './skins';
import { purgeExpiredChallenges } from './two-factor';
import { encryptionKey } from './two-factor/secret-box';
import { updateGateEverywhere } from './instances/gate-updates';
import { findConflict, firstAdminIdentity } from './users';

/** Apply pending migrations and create the first administrator from the environment. */
export async function bootstrap() {
  checkOrigin();
  // Fail at startup, not on the first sign-in with 2FA, when production has no key for the TOTP secrets.
  if (!dev) encryptionKey();
  await runMigrations();
  await seedAdmin();
  await purgeExpired();
  setInterval(() => purgeExpired().catch(console.error), 6 * 60 * 60 * 1000).unref();
  // Not awaited: GitHub being slow or down must never delay or stop the website from starting.
  void checkGateUpdates();
  setInterval(() => void checkGateUpdates(), 60 * 60 * 1000).unref();
}

/** New Takumi Gate releases reach every private instance within the hour (see instances/gate-updates.ts). */
async function checkGateUpdates() {
  if (env.TAKUMI_GATE_AUTO_UPDATE?.trim() === 'false') return;
  try {
    await updateGateEverywhere();
  } catch (error) {
    console.warn(`[takumi] No se pudo comprobar si hay una versión nueva de Takumi Gate: ${error instanceof Error ? error.message : error}`);
  }
}

async function purgeExpired() {
  await purgeExpiredSessions();
  await purgeExpiredTickets();
  await purgeExpiredGameTokens();
  await purgeExpiredChallenges();
  await purgeExpiredEmailTokens();
  await purgeDeletedAccounts();
  // After the account purge, so the skins of accounts erased just now go in the same run.
  await purgeOrphanTextures();
}

/**
 * Production servers must know their public URL: SvelteKit uses it for the form CSRF check and for
 * the absolute links in the API, and without it they would come from the request's Host header.
 */
function checkOrigin() {
  if (dev) return;
  const origin = env.ORIGIN?.trim();
  if (!origin) throw new Error('[takumi] Define ORIGIN con la URL pública del sitio, p. ej. https://ejemplo.com');
  if (!URL.canParse(origin)) throw new Error(`[takumi] ORIGIN no es una URL válida (${origin}).`);
  const url = new URL(origin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !local) {
    throw new Error(`[takumi] ORIGIN debe usar https (${origin}). Sin https las cookies de sesión no son seguras.`);
  }
}

async function seedAdmin() {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).limit(1);
  if (existing) return;

  const { username, email } = firstAdminIdentity();
  const password = env.ADMIN_PASSWORD ?? '';
  if (!password && !dev) {
    // The production setup: no password in the environment (docs/DEPLOY.md §11).
    console.info(
      '[takumi] Todavía no hay ningún administrador: regístrate en la web y asciende tu cuenta con SQL (docs/DEPLOY.md §11).',
    );
    return;
  }
  const problem = checkUsername(username) ?? checkEmail(email) ?? checkPassword(password);
  if (problem) {
    console.warn(`[takumi] No hay ningún administrador. Define ADMIN_USERNAME, ADMIN_EMAIL y ADMIN_PASSWORD (${problem})`);
    return;
  }
  const conflict = await findConflict(username, email);
  if (conflict) {
    console.error(
      `[takumi] No se ha creado el administrador "${username}": ${conflict} ` +
        'Cambia ADMIN_USERNAME / ADMIN_EMAIL o asciende esa cuenta a admin en la base de datos.',
    );
    return;
  }
  await db.insert(users).values({ username, email, passwordHash: await hashPassword(password), role: 'admin' });
  console.info(`[takumi] Administrador "${username}" creado.`);
}
