import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { privateInstances } from '$lib/server/db/schema';
import { SESSION_EXPIRED, apiError, launcherUser } from '$lib/server/guards';
import { imageResponse } from '$lib/server/instances/image';
import { isMember } from '$lib/server/instances/service';
import { openRead } from '$lib/server/instances/storage';
import type { RequestHandler } from './$types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/launcher/instances/:id/image (Bearer token, members only)
 * -> 200 PNG or JPEG, the cover image whose SHA-256 is `image` in GET /api/launcher/instances
 * -> 404 when the instance has no image, does not exist, or the user is not a member
 */
export const GET: RequestHandler = async ({ request, params }) => {
  const user = await launcherUser(request);
  if (!user) return apiError(401, SESSION_EXPIRED);
  if (!UUID.test(params.id) || !(await isMember(params.id, user.id))) return apiError(404, 'Esta instancia no existe o ya no eres miembro.');
  const [instance] = await db
    .select({ imageSha: privateInstances.imageSha, imageType: privateInstances.imageType })
    .from(privateInstances)
    .where(eq(privateInstances.id, params.id));
  const response = instance && (await imageResponse(instance, openRead));
  return response || apiError(404, 'Esta instancia no tiene imagen.');
};
