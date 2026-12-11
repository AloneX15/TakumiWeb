import { error } from '@sveltejs/kit';
import { renderPublicMarkdown } from '$lib/server/content';
import { GUIDES, findGuide, guideSummary } from '$lib/server/guides';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
  const guide = findGuide(params.slug);
  if (!guide) error(404, 'No hemos encontrado esta guía.');
  return {
    guide: {
      ...guideSummary(guide),
      publishedAt: guide.publishedAt,
      updatedAt: guide.updatedAt,
      html: renderPublicMarkdown(guide.body),
    },
    others: GUIDES.filter((other) => other !== guide).map(guideSummary),
  };
};
