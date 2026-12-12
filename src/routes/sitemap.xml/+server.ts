import { listPostsForSitemap, listPublishedReleases } from '$lib/server/content';
import { localizePath } from '$lib/i18n/core';
import { LEGAL_PAGES } from '$lib/legal';
import { GUIDES, guidePaths } from '$lib/server/guides';
import { LEGAL_TEXTS } from '$lib/server/legal';
import { newest, renderSitemap, type SitemapEntry } from '$lib/server/sitemap';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
  const [posts, releases] = await Promise.all([listPostsForSitemap(), listPublishedReleases()]);
  const lastPost = newest(...posts.map((p) => p.updatedAt));
  const lastRelease = newest(...releases.map((r) => r.publishedAt));
  const lastGuide = newest(...GUIDES.map((g) => g.updatedAt));
  // Pages translated into every language: the Spanish one and its English version under /en.
  const pages: SitemapEntry[] = [
    { path: '/', lastModified: newest(lastPost, lastRelease) },
    { path: '/descargas', lastModified: lastRelease },
    { path: '/guias', lastModified: lastGuide },
    // An empty news page is marked noindex, so it is not offered either.
    ...(posts.length ? [{ path: '/noticias', lastModified: lastPost }] : []),
    { path: '/registro' },
    { path: '/login' },
    ...LEGAL_PAGES.map((page) => ({ path: `/${page}`, lastModified: LEGAL_TEXTS[page].updatedAt })),
  ];
  const entries: SitemapEntry[] = [
    ...pages,
    ...pages.map((entry) => ({ ...entry, path: localizePath(entry.path, 'en') })),
    // Guides have their own slug in each language.
    ...GUIDES.flatMap((g) => Object.values(guidePaths(g)).map((path) => ({ path, lastModified: g.updatedAt }))),
    // Posts are written in Spanish: only their Spanish page is canonical.
    ...posts.map((p) => ({ path: `/noticias/${p.slug}`, lastModified: p.updatedAt })),
  ];
  return new Response(renderSitemap(url.origin, entries), {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' },
  });
};
