import { building, dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js';
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as schema from './schema';

const MIGRATIONS = 'drizzle';
/** pg_advisory_lock key held while migrating. Any constant works; every instance of the app must use the same one. */
const MIGRATION_LOCK = 0x74616b75; // "taku"
/** How long startup keeps retrying while PostgreSQL is not accepting connections yet (container restarts). */
const STARTUP_WAIT_MS = 60_000;

type Connection = { db: unknown; migrate: () => Promise<void>; close: () => Promise<void> };

async function connect(): Promise<Connection> {
  const url = env.DATABASE_URL?.trim();
  if (url) {
    // Small default pool: one process on one vCPU gains nothing from more connections.
    const client = postgres(url, { max: Number(env.DATABASE_POOL_SIZE) || 5, connect_timeout: 10 });
    return {
      db: drizzlePostgres(client, { schema }),
      migrate: () => migrateWithLock(url),
      close: () => client.end({ timeout: 5 }),
    };
  }
  // `vite build` imports server modules to analyse them. postgres-js connects lazily, so this client never
  // opens a connection; it only lets the build finish without a database.
  if (building) {
    const client = postgres('postgres://build@localhost/build');
    return { db: drizzlePostgres(client, { schema }), migrate: async () => {}, close: async () => {} };
  }
  // Embedded Postgres for local development only: production must never end up with its data in the container.
  if (dev) return connectPglite();
  throw new Error(
    '[takumi] Falta DATABASE_URL (postgres://usuario:contraseña@host:5432/base). En producción no se usa la base de datos embebida.',
  );
}

async function connectPglite(): Promise<Connection> {
  // Imported only here, so production builds do not include PGlite at all.
  const [{ PGlite }, { drizzle }, { migrate }, { mkdirSync }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
    import('node:fs'),
  ]);
  const dir = env.PGLITE_DIR || './data/pglite';
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  return { db, migrate: () => migrate(db, { migrationsFolder: MIGRATIONS }), close: () => client.close() };
}

/**
 * Applies pending migrations on a dedicated connection that holds a PostgreSQL advisory lock, so two instances
 * starting together never run them at the same time: the second one waits, then finds nothing left to do.
 * Drizzle applies all pending migrations in a single transaction, and the lock belongs to the connection, so a
 * container killed half-way leaves neither a half-applied migration nor a stuck lock.
 */
async function migrateWithLock(url: string) {
  const sql = postgres(url, { max: 1, connect_timeout: 5, onnotice: () => {} });
  try {
    await waitForDatabase(sql);
    await sql`select pg_advisory_lock(${MIGRATION_LOCK})`;
    try {
      await migratePostgres(drizzlePostgres(sql), { migrationsFolder: MIGRATIONS });
    } finally {
      await sql`select pg_advisory_unlock(${MIGRATION_LOCK})`;
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function waitForDatabase(sql: postgres.Sql) {
  const deadline = Date.now() + STARTUP_WAIT_MS;
  for (let delay = 500; ; delay = Math.min(delay * 2, 5_000)) {
    try {
      await sql`select 1`;
      return;
    } catch (error) {
      if (Date.now() + delay > deadline) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(`[takumi] PostgreSQL aún no responde (${reason}); reintento en ${delay / 1000} s.`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

// Vite reloads server modules in development; keep one connection per process.
const holder = globalThis as unknown as { __takumiDb?: Promise<Connection> };
const connection = await (holder.__takumiDb ??= connect());

/** Typed query builder shared by both drivers (same schema, same SQL dialect). */
export const db = connection.db as ReturnType<typeof drizzlePostgres<typeof schema>>;

export const runMigrations = connection.migrate;

/** Closes the connection pool. Called once on shutdown, after the HTTP server has stopped. */
export const closeDatabase = connection.close;

export { schema };
