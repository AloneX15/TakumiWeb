import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import * as schema from './db/schema';

const client = new PGlite();
const testDb = drizzle(client, { schema });

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('./db', () => ({ db: testDb }));

const { createUser } = await import('./users');
const input = { username: 'steve', email: 'steve@example.com', password: 'some-password' };
const TAKEN = 'Ese nombre de usuario o correo ya está registrado.';

beforeAll(async () => {
  await migrate(testDb, { migrationsFolder: 'drizzle' });
});

afterEach(() => vi.restoreAllMocks());

it('says the name is taken only when it is, also for two sign-ups at once', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const results = await Promise.all([createUser(input), createUser(input)]);
  expect(results.filter((result) => result.ok)).toHaveLength(1);
  expect(results.find((result) => !result.ok)).toMatchObject({ status: 400 });
  expect(await createUser({ ...input, selfService: true })).toEqual({ ok: false, status: 400, error: TAKEN });
  expect(log).not.toHaveBeenCalled();
});

it('logs any other database failure, without the user’s data', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await client.exec(`alter table users add constraint no_alex check (username <> 'alex')`);
  const result = await createUser({ ...input, username: 'alex', email: 'alex@example.com' });
  expect(result).toMatchObject({ ok: false, status: 500 });
  expect(result).not.toMatchObject({ error: TAKEN });
  const line = log.mock.calls.flat().join();
  expect(line).toContain('23514');
  expect(line).not.toContain('alex@example.com');
  expect(line).not.toContain('argon2');
});
