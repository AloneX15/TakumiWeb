import { json } from '@sveltejs/kit';
import { loaderVersions, minecraftVersions } from '$lib/server/game-versions';
import { apiError } from '$lib/server/guards';
import type { RequestHandler } from './$types';

/**
 * Versions for the private instance form (signed-in users only, so the site is not a public proxy).
 * GET ?               -> { minecraft: [{ id, type }] }
 * GET ?loader=&minecraft= -> { loader: [{ version, stable }] }
 * A source that cannot be reached answers an empty list with `unavailable: true`; the form then lets the organizer
 * type the version.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
  if (!locals.user) return apiError(401, 'Inicia sesión.');
  const loader = url.searchParams.get('loader');
  const minecraft = url.searchParams.get('minecraft');
  const headers = { 'cache-control': 'private, max-age=600' };
  try {
    if (loader && minecraft) return json({ loader: await loaderVersions(loader, minecraft) }, { headers });
    return json({ minecraft: await minecraftVersions() }, { headers });
  } catch (error) {
    console.warn(`[takumi] Lista de versiones no disponible: ${error instanceof Error ? error.message : error}`);
    return json(loader ? { loader: [], unavailable: true } : { minecraft: [], unavailable: true });
  }
};
