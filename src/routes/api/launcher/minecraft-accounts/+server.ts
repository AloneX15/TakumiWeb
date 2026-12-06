import { json } from '@sveltejs/kit';
import { SESSION_EXPIRED, apiError, launcherUser, readJson, str } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, RateLimiter } from '$lib/server/rate-limit';
import { linkMinecraftAccount } from '$lib/server/skins';
import type { RequestHandler } from './$types';

const linkLimiter = new RateLimiter(20, 60 * 60 * 1000);

/**
 * POST /api/launcher/minecraft-accounts { access_token } (Bearer token)
 * Links the premium Minecraft account behind the access token to the signed-in user, so players on online-mode
 * servers see that user's Takumi skin. The token is checked with Mojang and not stored.
 * -> 200 { uuid, name } | 400/401/429/502 { error }
 */
export const POST: RequestHandler = async ({ request }) => {
  const user = await launcherUser(request);
  if (!user) return apiError(401, SESSION_EXPIRED);
  if (!linkLimiter.take(user.id)) return apiError(429, RATE_LIMIT_MESSAGE);
  const token = str((await readJson(request)).access_token).trim();
  if (!token || token.length > 4096) return apiError(400, 'Falta la sesión de Minecraft.');
  const result = await linkMinecraftAccount(user.id, token);
  return result.ok ? json({ uuid: result.uuid, name: result.name }) : apiError(result.status, result.error);
};
