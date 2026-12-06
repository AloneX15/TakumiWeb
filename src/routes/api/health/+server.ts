import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import type { RequestHandler } from './$types';

/** A health check must answer quickly: a database that takes longer than this counts as down. */
const DB_TIMEOUT_MS = 2_000;

/** GET /api/health — liveness + database check for Docker / load balancers. */
export const GET: RequestHandler = async () => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), DB_TIMEOUT_MS);
  });
  try {
    await Promise.race([db.execute(sql`select 1`), timeout]);
    return json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
  } catch {
    return json({ ok: false }, { status: 503, headers: { 'cache-control': 'no-store' } });
  } finally {
    clearTimeout(timer);
  }
};
