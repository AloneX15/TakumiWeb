import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from './db';
import { gameTokens, sessions, users } from './db/schema';
import { GAME_TOKEN_PREFIX, gameTokenExpiry, isGameTokenFormat } from './game-tokens-format';
import { bearerToken } from './guards';

export { GAME_TOKEN_REQUIRED } from './game-tokens-format';

/**
 * Tokens for the Takumi Skins mod. Takumi Launcher asks for one before starting a game and passes it in
 * TAKUMI_SKINS_TOKEN; the skin API only answers requests that carry a valid one, so the mod (and the API) only work
 * from Takumi Launcher. The plain token is returned once and only its SHA-256 is stored.
 */

function hash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function issueGameToken(userId: string, sessionId: string, sessionExpiresAt: Date) {
  const token = GAME_TOKEN_PREFIX + randomBytes(32).toString('base64url');
  const expiresAt = gameTokenExpiry(Date.now(), sessionExpiresAt);
  await db.insert(gameTokens).values({ id: hash(token), sessionId, userId, expiresAt });
  return { token, expiresAt };
}

/** The user behind the request's `Authorization: Bearer sktk_…`, or null when it is missing, expired or revoked. */
export async function gameTokenUser(request: Request) {
  const token = bearerToken(request);
  if (!token || !isGameTokenFormat(token)) return null;
  const id = hash(token);
  const [row] = await db
    .select({ id: gameTokens.id, userId: users.id, lastUsedAt: gameTokens.lastUsedAt, bannedAt: users.bannedAt, deletionRequestedAt: users.deletionRequestedAt })
    .from(gameTokens)
    .innerJoin(users, eq(users.id, gameTokens.userId))
    .innerJoin(sessions, eq(sessions.id, gameTokens.sessionId))
    .where(and(eq(gameTokens.id, id), gt(gameTokens.expiresAt, new Date())))
    .limit(1);
  if (!row || row.bannedAt || row.deletionRequestedAt) return null;
  // Written at most once an hour: every client sends a lookup every few seconds while players are around.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60 * 60 * 1000) {
    await db.update(gameTokens).set({ lastUsedAt: new Date() }).where(eq(gameTokens.id, id));
  }
  return { id: row.id, userId: row.userId };
}

export async function purgeExpiredGameTokens() {
  await db.delete(gameTokens).where(lt(gameTokens.expiresAt, new Date()));
}
