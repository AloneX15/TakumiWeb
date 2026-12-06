import { apiError } from '$lib/server/guards';
import { deleteHandler, getHandler, patchHandler, putHandler } from '$lib/server/skin-routes';
import type { RequestEvent, RequestHandler } from './$types';

/**
 * The same skin endpoints as /api/launcher/skin for the website's cookie session. A cross-site page cannot call them:
 * PUT, PATCH and DELETE need a CORS preflight, which these endpoints never answer.
 */
function signedIn(event: RequestEvent) {
  return event.locals.user ?? null;
}

const SIGNED_OUT = 'Inicia sesión para cambiar tu skin.';

export const GET: RequestHandler = async (event) => {
  const user = signedIn(event);
  return user ? getHandler(user.id) : apiError(401, SIGNED_OUT);
};

export const PUT: RequestHandler = async (event) => {
  const user = signedIn(event);
  return user ? putHandler(user.id, event.request, event.url) : apiError(401, SIGNED_OUT);
};

export const PATCH: RequestHandler = async (event) => {
  const user = signedIn(event);
  return user ? patchHandler(user.id, event.request) : apiError(401, SIGNED_OUT);
};

export const DELETE: RequestHandler = async (event) => {
  const user = signedIn(event);
  return user ? deleteHandler(user.id, event.url) : apiError(401, SIGNED_OUT);
};
