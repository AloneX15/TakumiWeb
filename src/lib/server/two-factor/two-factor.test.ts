import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from '../db/schema';

// Real Postgres (embedded) and a fixed encryption key.
const client = new PGlite();
const testDb = drizzle(client, { schema });

vi.mock('$env/dynamic/private', () => ({ env: { TOTP_ENCRYPTION_KEY: randomBytes(32).toString('base64') } }));
vi.mock('../db', () => ({ db: testDb }));

const twoFactor = await import('./index');
const { open, seal } = await import('./secret-box');
const { decodeBase32, hotp, stepAt } = await import('./totp');

let userId: string;

beforeAll(async () => {
  await migrate(testDb, { migrationsFolder: 'drizzle' });
});

beforeEach(async () => {
  await testDb.delete(schema.users);
  const [user] = await testDb
    .insert(schema.users)
    .values({ username: 'steve', email: 'steve@example.com', passwordHash: 'x' })
    .returning();
  userId = user.id;
});

afterEach(() => {
  vi.useRealTimers();
});

/** The code the user's app would show at `time`. */
function appCode(secret: string, time = Date.now()) {
  return hotp(decodeBase32(secret), stepAt(time));
}

async function enable() {
  const setup = (await twoFactor.pendingSetup(userId, 'steve'))!;
  const codes = (await twoFactor.confirmSetup(userId, appCode(setup.secret)))!;
  return { secret: setup.secret, codes };
}

describe('secret box', () => {
  it('only opens for the same user and untouched data', () => {
    const sealed = seal('SECRET', 'user-a');
    expect(open(sealed, 'user-a')).toBe('SECRET');
    expect(() => open(sealed, 'user-b')).toThrow();
    const parts = sealed.split('.');
    parts[2] = Buffer.from('other').toString('base64url');
    expect(() => open(parts.join('.'), 'user-a')).toThrow();
  });
});

describe('setup', () => {
  it('keeps the same pending secret until it is confirmed, stored encrypted', async () => {
    const first = (await twoFactor.pendingSetup(userId, 'steve'))!;
    const again = (await twoFactor.pendingSetup(userId, 'steve'))!;
    expect(again.secret).toBe(first.secret);
    expect(first.uri).toContain(`secret=${first.secret}`);
    expect(first.qrSvg).toMatch(/^<svg/);
    const [row] = await testDb.select().from(schema.users).where(eq(schema.users.id, userId));
    expect(row.totpSecret).not.toContain(first.secret);
    expect(row.totpEnabledAt).toBeNull();
    expect((await twoFactor.twoFactorStatus(userId)).enabled).toBe(false);
  });

  it('turns on only with a right code and returns 10 recovery codes', async () => {
    const setup = (await twoFactor.pendingSetup(userId, 'steve'))!;
    expect(await twoFactor.confirmSetup(userId, '000000')).toBeNull();
    const codes = await twoFactor.confirmSetup(userId, appCode(setup.secret));
    expect(codes).toHaveLength(twoFactor.RECOVERY_CODE_COUNT);
    expect(await twoFactor.twoFactorStatus(userId)).toMatchObject({ enabled: true, remainingCodes: 10 });
    expect(await twoFactor.pendingSetup(userId, 'steve')).toBeNull();
  });
});

describe('verifySecondFactor', () => {
  it('accepts an app code once (no replay)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
    const { secret } = await enable();
    // The code used to confirm the setup cannot sign in.
    expect(await twoFactor.verifySecondFactor(userId, appCode(secret))).toBeNull();
    vi.setSystemTime(new Date('2027-01-01T00:00:30Z'));
    const code = appCode(secret);
    expect(await twoFactor.verifySecondFactor(userId, code)).toBe('totp');
    expect(await twoFactor.verifySecondFactor(userId, code)).toBeNull();
    expect(await twoFactor.verifySecondFactor(userId, '123456')).toBeNull();
  });

  it('accepts each recovery code once, however it is typed', async () => {
    const { codes } = await enable();
    expect(await twoFactor.verifySecondFactor(userId, codes[0].toUpperCase())).toBe('recovery');
    expect(await twoFactor.verifySecondFactor(userId, codes[0])).toBeNull();
    expect(await twoFactor.verifySecondFactor(userId, 'aaaaa-bbbbb')).toBeNull();
    expect((await twoFactor.twoFactorStatus(userId)).remainingCodes).toBe(9);
  });

  it('regenerating recovery codes invalidates the old ones', async () => {
    const { codes } = await enable();
    const fresh = await twoFactor.regenerateRecoveryCodes(userId);
    expect(await twoFactor.verifySecondFactor(userId, codes[1])).toBeNull();
    expect(await twoFactor.verifySecondFactor(userId, fresh[1])).toBe('recovery');
  });

  it('does nothing for an account without 2FA', async () => {
    expect(await twoFactor.verifySecondFactor(userId, '123456')).toBeNull();
  });
});

describe('disable / admin reset', () => {
  it('removes the secret, the recovery codes and pending sign-ins', async () => {
    const { codes } = await enable();
    const { token } = await twoFactor.createChallenge(userId);
    await twoFactor.disableTwoFactor(userId);
    expect(await twoFactor.twoFactorStatus(userId)).toMatchObject({ enabled: false, remainingCodes: 0 });
    expect(await twoFactor.verifySecondFactor(userId, codes[0])).toBeNull();
    expect(await twoFactor.challengeUser(token)).toBeNull();
    const [row] = await testDb.select().from(schema.users).where(eq(schema.users.id, userId));
    expect(row.totpSecret).toBeNull();
  });
});

describe('sign-in challenges', () => {
  it('identify the user until they expire or run out of attempts', async () => {
    const { token } = await twoFactor.createChallenge(userId);
    expect(await twoFactor.challengeUser(token)).toBe(userId);
    expect(await twoFactor.challengeUser('other')).toBeNull();
    expect(await twoFactor.challengeUser(undefined)).toBeNull();

    for (let i = 0; i < twoFactor.CHALLENGE_MAX_ATTEMPTS - 1; i++) await twoFactor.failChallenge(token);
    expect(await twoFactor.challengeUser(token)).toBe(userId);
    await twoFactor.failChallenge(token);
    expect(await twoFactor.challengeUser(token)).toBeNull();
  });

  it('expire after a few minutes and are purged', async () => {
    const { token } = await twoFactor.createChallenge(userId);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + twoFactor.CHALLENGE_TTL_MS + 1000);
    expect(await twoFactor.challengeUser(token)).toBeNull();
    await twoFactor.purgeExpiredChallenges();
    expect(await testDb.select().from(schema.loginChallenges)).toHaveLength(0);
  });

  it('are single-use once deleted', async () => {
    const { token } = await twoFactor.createChallenge(userId);
    await twoFactor.deleteChallenge(token);
    expect(await twoFactor.challengeUser(token)).toBeNull();
  });
});
