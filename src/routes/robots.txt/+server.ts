import type { RequestHandler } from './$types';

/**
 * Only what crawlers must not request at all: the API, and the download links, which count a download each time.
 * Private pages are not listed: they answer with `noindex` (hooks.server.ts), which a crawler has to be able to read.
 */
export const GET: RequestHandler = ({ url }) =>
  new Response(
    `User-agent: *\nDisallow: /api/\nDisallow: /descargas/*/descargar\n\nSitemap: ${url.origin}/sitemap.xml\n`,
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } },
  );
