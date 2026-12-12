import { GUIDES, guideSummary } from '$lib/server/guides';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
  guides: GUIDES.map((guide) => guideSummary(guide, locals.locale)),
});
