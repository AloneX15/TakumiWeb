import { error } from '@sveltejs/kit';
import { listPublishedPosts } from '$lib/server/content';
import type { PostCategory } from '$lib/server/db/schema';
import type { PageServerLoad } from './$types';

const PER_PAGE = 12;
const CATEGORIES: PostCategory[] = ['news', 'update', 'blog'];

export const load: PageServerLoad = async ({ url }) => {
  const raw = url.searchParams.get('categoria');
  const category = CATEGORIES.includes(raw as PostCategory) ? (raw as PostCategory) : undefined;
  const rawPage = url.searchParams.get('pagina') ?? '';
  const page = /^\d{1,6}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const { posts, total } = await listPublishedPosts({ category, limit: PER_PAGE, offset: (page - 1) * PER_PAGE });
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  // A real 404: search engines treat an empty page answered with 200 as an error of the site.
  if (page > pages) error(404, 'Esta página de noticias no existe.');
  return { posts, category: category ?? null, page, pages };
};
