import { GUIDES, guideSummary } from '$lib/server/guides';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ guides: GUIDES.map(guideSummary) });
