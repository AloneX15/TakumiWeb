import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from '../db/schema';

// Real Postgres (embedded) and a fake Resend.
const client = new PGlite();
const testDb = drizzle(client, { schema });
const env: Record<string, string> = {};

vi.mock('$app/environment', () => ({ dev: false, building: false, browser: false }));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('../db', () => ({ db: testDb }));

const account = await import('./account');
const { emailEnabled } = await import('./send');
const { createSession, verifyPassword } = await import('../auth');
const { createUser } = await import('../users');

const ORIGIN = 'https://takumi.example';
const fetchMock = vi.fn<typeof fetch>();
let userId = '';

const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init!.body)));
const lastToken = () => /\/([\w-]{43})\s/.exec(sent().at(-1).text)![1];
const user = async () => (await testDb.select().from(schema.users).where(eq(schema.users.id, userId)))[0];

async function resetToken() {
  const before = fetchMock.mock.calls.length;
  account.sendPasswordResetInBackground('steve@example.com', ORIGIN, 'es');
  await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBe(before + 1));
  return lastToken();
}

beforeAll(async () => {
  await migrate(testDb, { migrationsFolder: 'drizzle' });
});

beforeEach(async () => {
  Object.assign(env, { ORIGIN, RESEND_API_KEY: 're_test', EMAIL_FROM: '' });
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async () => Response.json({ id: '1' }));
  await testDb.delete(schema.users);
  const result = await createUser({ username: 'steve', email: 'steve@example.com', password: 'old-password' });
  if (!result.ok) throw new Error(result.error);
  userId = result.id;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sending', () => {
  it('needs a key and a sender', () => {
    expect(emailEnabled()).toBe(true);
    env.RESEND_API_KEY = '';
    expect(emailEnabled()).toBe(false);
    Object.assign(env, { RESEND_API_KEY: 're_test', ORIGIN: 'http://localhost:3000' });
    expect(emailEnabled()).toBe(false);
  });

  it('sends from the site domain, in the language of the page', async () => {
    expect(await account.sendVerification(userId, ORIGIN, 'en')).toBe('sent');
    const [mail] = sent();
    expect(mail.from).toBe('Takumi Launcher <no-reply@takumi.example>');
    expect(mail.to).toEqual(['steve@example.com']);
    expect(mail.text).toContain(`${ORIGIN}/en/verificar-correo/`);
  });

  it('reports a rejection without logging the address', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockImplementation(async () =>
      Response.json({ name: 'validation_error', message: 'bad steve@example.com' }, { status: 422 }),
    );
    expect(await account.sendVerification(userId, ORIGIN, 'es')).toBe('failed');
    expect(log.mock.calls.flat().join()).toContain('422 validation_error');
    expect(log.mock.calls.flat().join()).not.toContain('steve@');
  });

  it('limits the e-mails of one account', async () => {
    for (let i = 0; i < 5; i++) expect(await account.sendVerification(userId, ORIGIN, 'es')).toBe('sent');
    expect(await account.sendVerification(userId, ORIGIN, 'es')).toBe('limited');
  });
});

describe('confirming the address', () => {
  it('works once, and only for its purpose', async () => {
    await account.sendVerification(userId, ORIGIN, 'es');
    const token = lastToken();
    expect(await account.resetPassword(token, 'new-password')).toBe(false);
    expect(await account.confirmEmail(token)).toBe(true);
    expect((await user()).emailVerifiedAt).toBeInstanceOf(Date);
    expect(await account.confirmEmail(token)).toBe(false);
    expect(await account.sendVerification(userId, ORIGIN, 'es')).toBe('already');
  });

  it('has to be repeated for a new address, and links to the old one stop working', async () => {
    await account.sendVerification(userId, ORIGIN, 'es');
    const verify = lastToken();
    const reset = await resetToken();
    await testDb.update(schema.users).set({ emailVerifiedAt: new Date() });
    await account.changeEmail(testDb as never, userId, 'alex@example.com');
    expect((await user()).emailVerifiedAt).toBeNull();
    expect(await account.confirmEmail(verify)).toBe(false);
    expect(await account.resetPassword(reset, 'new-password')).toBe(false);
  });
});

describe('forgotten password', () => {
  it('changes it once, closes every session and keeps 2FA', async () => {
    await createSession(userId, 'launcher', null);
    await testDb.update(schema.users).set({ totpSecret: 'sealed', totpEnabledAt: new Date() });
    const token = await resetToken();
    expect(await account.resetPassword(token, 'new-password')).toBe(true);
    const row = await user();
    expect(await verifyPassword(row.passwordHash, 'new-password')).toBe(true);
    expect(row.totpEnabledAt).not.toBeNull();
    expect(row.emailVerifiedAt).not.toBeNull();
    expect(await testDb.select().from(schema.sessions)).toEqual([]);
    expect(await account.resetPassword(token, 'another-one')).toBe(false);
  });

  it('expires after an hour and is then purged', async () => {
    const token = await resetToken();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61 * 60 * 1000 });
    expect(await account.isLinkValid(token, 'reset_password')).toBe(false);
    expect(await account.resetPassword(token, 'new-password')).toBe(false);
    await account.purgeExpiredEmailTokens();
    expect(await testDb.select().from(schema.emailTokens)).toEqual([]);
  });

  it('does not work for a suspended account', async () => {
    const token = await resetToken();
    await testDb.update(schema.users).set({ bannedAt: new Date() });
    expect(await account.resetPassword(token, 'new-password')).toBe(false);
  });

  it('stops working when the password changes some other way', async () => {
    const token = await resetToken();
    await account.dropResetLinks(userId);
    expect(await account.isLinkValid(token, 'reset_password')).toBe(false);
  });
});
