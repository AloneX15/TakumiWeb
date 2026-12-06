import { json } from '@sveltejs/kit';
import { validateSession } from '$lib/server/auth';
import { issueGameToken } from '$lib/server/game-tokens';
import { SESSION_EXPIRED, apiError, bearerToken } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, RateLimiter } from '$lib/server/rate-limit';
import type { RequestHandler } from './$types';

/** The launcher asks for one per game it starts. */
const tokenLimiter = new RateLimiter(60, 60 * 60 * 1000);

/**
 * POST /api/launcher/skins-token (Bearer launcher session)
 * -> 200 { token: "sktk_…", expires_at } for TAKUMI_SKINS_TOKEN | 401/429 { error }
 * The token lasts 7 days (never longer than the session) and dies with the session that issued it.
 */
export const POST: RequestHandler = async ({ request }) => {
  const session = await validateSession(bearerToken(request), 'launcher');
  if (!session) return apiError(401, SESSION_EXPIRED);
  if (!tokenLimiter.take(session.user.id)) return apiError(429, RATE_LIMIT_MESSAGE);
  const { token, expiresAt } = await issueGameToken(session.user.id, session.session.id, session.session.expiresAt);
  return json({ token, expires_at: expiresAt.toISOString() }, { headers: { 'cache-control': 'no-store' } });
};
