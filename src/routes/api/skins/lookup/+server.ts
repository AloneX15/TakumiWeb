import { json } from '@sveltejs/kit';
import { GAME_TOKEN_REQUIRED, gameTokenUser } from '$lib/server/game-tokens';
import { apiError, readJson } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, RateLimiter } from '$lib/server/rate-limit';
import { parseLookup } from '$lib/server/skin-identity';
import { lookupSkins } from '$lib/server/skins';
import type { RequestHandler } from './$types';

/** Clients batch every player they see; a busy server with many players stays well below this. */
const lookupLimiter = new RateLimiter(240, 60 * 1000);



/**
 * POST /api/skins/lookup { players: [{ uuid, name }] } (Bearer sktk_ game token, at most 64 players)
 * -> 200 { profiles: { <uuid>: { skin, model, cape } | null } } with texture hashes for /api/skins/textures/<sha>.png
 */
export const POST: RequestHandler = async ({ request }) => {
  const caller = await gameTokenUser(request);
  if (!caller) return apiError(401, GAME_TOKEN_REQUIRED);
  if (!lookupLimiter.take(caller.id)) return apiError(429, RATE_LIMIT_MESSAGE);
  const parsed = parseLookup(await readJson(request));
  if (!parsed.ok) return apiError(400, parsed.error);
  const profiles = await lookupSkins(parsed.players);
  return json({ profiles }, { headers: { 'cache-control': 'no-store' } });
};
