import { error, redirect } from '@sveltejs/kit';
import { renderPublicMarkdown } from '$lib/server/content';
import { GUIDES, findGuide, guidePaths, guideSummary } from '$lib/server/guides';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
  const found = findGuide(params.slug, locals.locale);
  if (!found) error(404, 'No hemos encontrado esta guía.');
  // A link to the guide in the other language: the same guide in this one.
  if ('redirect' in found) redirect(308, found.redirect);
  const { guide } = found;
  return {
    guide: {
      ...guideSummary(guide, locals.locale),
      paths: guidePaths(guide),
      publishedAt: guide.publishedAt,
      updatedAt: guide.updatedAt,
      html: renderPublicMarkdown(guide.text[locals.locale].body),
    },
    others: GUIDES.filter((other) => other !== guide).map((other) => guideSummary(other, locals.locale)),
  };
};
