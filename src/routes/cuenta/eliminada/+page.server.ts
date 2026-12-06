import { redirect } from '@sveltejs/kit';
import { supportEmail } from '$lib/server/support';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
  // Someone signed in has nothing to see here.
  if (locals.user) redirect(303, '/cuenta');
  const until = new Date(url.searchParams.get('hasta') ?? '');
  return {
    deadline: Number.isNaN(until.getTime()) ? null : until.toISOString(),
    supportEmail: supportEmail(),
  };
};
