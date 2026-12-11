import { CATEGORY_LABELS } from '$lib/format';
import { SITE_NAME, escapeXml } from '$lib/seo';
import { listPublishedPosts } from '$lib/server/content';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
  const { posts } = await listPublishedPosts({ limit: 20 });
  const items = posts.map((post) => {
    const link = escapeXml(`${url.origin}/noticias/${post.slug}`);
    return [
      '    <item>',
      `      <title>${escapeXml(post.title)}</title>`,
      `      <link>${link}</link>`,
      `      <guid isPermaLink="false">${post.id}</guid>`,
      `      <category>${escapeXml(CATEGORY_LABELS[post.category])}</category>`,
      ...(post.publishedAt ? [`      <pubDate>${post.publishedAt.toUTCString()}</pubDate>`] : []),
      ...(post.excerpt ? [`      <description>${escapeXml(post.excerpt)}</description>`] : []),
      '    </item>',
    ].join('\n');
  });
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>Noticias de ${SITE_NAME}</title>`,
    `    <link>${escapeXml(`${url.origin}/noticias`)}</link>`,
    `    <description>Novedades, actualizaciones del launcher y artículos del equipo de Takumi.</description>`,
    '    <language>es</language>',
    `    <atom:link href="${escapeXml(`${url.origin}/noticias/rss.xml`)}" rel="self" type="application/rss+xml" />`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
  return new Response(xml, {
    headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=600' },
  });
};
