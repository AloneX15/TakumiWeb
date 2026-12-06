import { requireUser } from '$lib/server/guards';
import { canCreateInstances } from '$lib/server/instances/access';
import { instancesForUser } from '$lib/server/instances/service';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const user = requireUser(event);
  // Admins see every instance only with 2FA on (moderation is an admin power).
  const { own, others } = await instancesForUser(event.locals.twoFactor ? user : { ...user, role: 'user' });
  return { own, others, canCreate: canCreateInstances(user) };
};
