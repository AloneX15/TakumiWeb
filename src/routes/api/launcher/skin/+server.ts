import { SESSION_EXPIRED, apiError, launcherUser } from '$lib/server/guards';
import { deleteHandler, getHandler, patchHandler, putHandler } from '$lib/server/skin-routes';
import type { RequestHandler } from './$types';

/**
 * The signed-in user's skin and cape, from Takumi Launcher (Bearer token).
 * GET -> { skin, model, cape } · PUT ?kind=skin|cape[&model=] (PNG body) · PATCH { model } · DELETE ?kind=
 */
export const GET: RequestHandler = async ({ request }) => {
  const user = await launcherUser(request);
  return user ? getHandler(user.id) : apiError(401, SESSION_EXPIRED);
};

export const PUT: RequestHandler = async ({ request, url }) => {
  const user = await launcherUser(request);
  return user ? putHandler(user.id, request, url) : apiError(401, SESSION_EXPIRED);
};

export const PATCH: RequestHandler = async ({ request }) => {
  const user = await launcherUser(request);
  return user ? patchHandler(user.id, request) : apiError(401, SESSION_EXPIRED);
};

export const DELETE: RequestHandler = async ({ request, url }) => {
  const user = await launcherUser(request);
  return user ? deleteHandler(user.id, url) : apiError(401, SESSION_EXPIRED);
};
