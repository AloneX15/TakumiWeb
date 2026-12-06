import { error } from '@sveltejs/kit';
import { requireInstance } from '$lib/server/instances/access';
import { imageResponse } from '$lib/server/instances/image';
import { openRead } from '$lib/server/instances/storage';
import type { RequestHandler } from './$types';

/** GET /instancias/:id/imagen[?v=<sha>] — the cover image, for members (cookie session). */
export const GET: RequestHandler = async (event) => {
  const { instance } = await requireInstance(event, 'member');
  const response = await imageResponse(instance, openRead);
  if (!response) error(404, 'Esta instancia no tiene imagen.');
  return response;
};
