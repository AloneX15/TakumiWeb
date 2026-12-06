import { error } from '@sveltejs/kit';
import { gameTokenUser } from '$lib/server/game-tokens';
import { launcherUser } from '$lib/server/guards';
import { openRead } from '$lib/server/instances/storage';
import { isPublicTexture } from '$lib/server/skins';
import type { RequestHandler } from './$types';

const FILE = /^([0-9a-f]{64})\.png$/;

/**
 * GET /api/skins/textures/<sha256>.png
 * For the Takumi Skins mod (Bearer sktk_ game token), the launcher's preview (Bearer launcher session) and the
 * website (cookie). Only blobs some user wears as skin or cape are served, so this cannot read private instance files
 * that share the same store. The content never changes for a given hash, so clients may cache it for a year.
 */
export const GET: RequestHandler = async ({ params, request, locals }) => {
  const signedIn =
    !!locals.user || (await gameTokenUser(request)) !== null || (await launcherUser(request)) !== null;
  if (!signedIn) error(401, 'Inicia sesión en Takumi para ver esta textura.');
  const sha = FILE.exec(params.file)?.[1];
  if (!sha || !(await isPublicTexture(sha))) error(404, 'Textura no encontrada.');
  const body = await openRead(sha);
  if (!body) error(404, 'Textura no encontrada.');
  return new Response(body, {
    headers: {
      'content-type': 'image/png',
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
};
