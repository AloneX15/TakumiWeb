import { listPostsForSitemap, listPublishedReleases } from '$lib/server/content';
import { GUIDES } from '$lib/server/guides';
import { newest, renderSitemap, type SitemapEntry } from '$lib/server/sitemap';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
  const [posts, releases] = await Promise.all([listPostsForSitemap(), listPublishedReleases()]);
  const lastPost = newest(...posts.map((p) => p.updatedAt));
  const lastRelease = newest(...releases.map((r) => r.publishedAt));
  const entries: SitemapEntry[] = [
    { path: '/', lastModified: newest(lastPost, lastRelease) },
    { path: '/descargas', lastModified: lastRelease },
    { path: '/guias', lastModified: newest(...GUIDES.map((g) => g.updatedAt)) },
    ...GUIDES.map((g) => ({ path: `/guias/${g.slug}`, lastModified: g.updatedAt })),
    // An empty news page is marked noindex, so it is not offered either.
    ...(posts.length ? [{ path: '/noticias', lastModified: lastPost }] : []),
    ...posts.map((p) => ({ path: `/noticias/${p.slug}`, lastModified: p.updatedAt })),
    { path: '/registro' },
    { path: '/login' },
  ];
  return new Response(renderSitemap(url.origin, entries), {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' },
  });
};
