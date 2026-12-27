import { error } from '@sveltejs/kit';
import { htmlToText, metaDescription } from '$lib/seo';
import { getPublishedPost, renderPublicMarkdown } from '$lib/server/content';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
  const post = await getPublishedPost(params.slug);
  if (!post) error(404, 'No hemos encontrado esta noticia.');
  const html = renderPublicMarkdown(post.body);
  return {
    post: {
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      category: post.category,
      coverUrl: post.coverUrl,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
      html,
      description: metaDescription(post.excerpt || htmlToText(html) || post.title),
    },
  };
};
