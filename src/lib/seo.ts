/**
 * Shared pieces for search engines and link previews: site names, text helpers and schema.org objects.
 * Everything takes the site's origin as an argument, so the domain is never written here. Safe for the browser.
 */
import { PLATFORM_NAMES, type Platform } from './downloads';

export const SITE_NAME = 'Takumi Launcher';
export const PUBLISHER = 'TakumiStudios';
export const GITHUB_URL = 'https://github.com/AloneX15/TakumiLauncher';
export const SITE_DESCRIPTION =
  'Launcher de Minecraft gratuito para Windows, macOS y Linux. Instala Fabric, Forge, NeoForge o Quilt, mods y modpacks de Modrinth con un clic.';

/** Default link preview image (static/og.png). */
export const OG_IMAGE = { path: '/og.png', width: 1200, height: 630, alt: 'Takumi Launcher, launcher de Minecraft' };

/**
 * Route ids that search engines may index. Every other page (account, admin, private instances, invitations…) is
 * answered with `X-Robots-Tag: noindex` from hooks.server.ts, so a new route stays out of search until added here.
 */
export const INDEXABLE_ROUTES: ReadonlySet<string> = new Set([
  '/',
  '/descargas',
  '/guias',
  '/guias/[slug]',
  '/noticias',
  '/noticias/[slug]',
  '/registro',
  '/login',
]);

/** Search results cut descriptions at about 160 characters: cut at a word instead. */
export function metaDescription(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > max / 2 ? space : undefined).replace(/[\s.,;:]+$/, '')}…`;
}

/** Plain text of some rendered HTML, for descriptions of posts without an excerpt. */
export function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeXml(value: string): string {
  return value
    // Characters XML 1.0 does not allow, not even escaped.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// schema.org ----------------------------------------------------------------------------------------------------------

export type JsonLd = Record<string, unknown>;

/** The whole <script> element. `<` is escaped, so no text inside can close it or open another one. */
export function jsonLdScript(items: JsonLd[]): string {
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': items }).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</${'script'}>`;
}

const iso = (value: Date | string) => new Date(value).toISOString();

export function organizationLd(origin: string): JsonLd {
  return {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: PUBLISHER,
    url: `${origin}/`,
    logo: { '@type': 'ImageObject', url: `${origin}/icon-512.png`, width: 512, height: 512 },
    sameAs: [GITHUB_URL],
  };
}

export function websiteLd(origin: string): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    name: SITE_NAME,
    alternateName: ['Takumi', 'TakumiLauncher'],
    url: `${origin}/`,
    inLanguage: 'es',
    publisher: { '@id': `${origin}/#organization` },
  };
}

type ReleaseSummary = { version: string; publishedAt: Date | string | null; downloads: { platform: Platform }[] };

export function softwareLd(origin: string, release: ReleaseSummary): JsonLd {
  const platforms = [...new Set(release.downloads.map((d) => PLATFORM_NAMES[d.platform]))];
  return {
    '@type': 'SoftwareApplication',
    '@id': `${origin}/#software`,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: `${origin}/`,
    image: `${origin}/icon-512.png`,
    applicationCategory: 'GameApplication',
    operatingSystem: platforms.join(', '),
    softwareVersion: release.version,
    ...(release.publishedAt && { dateModified: iso(release.publishedAt) }),
    downloadUrl: `${origin}/descargas`,
    inLanguage: ['es', 'en'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    publisher: { '@id': `${origin}/#organization` },
  };
}

type ArticleInput = {
  type: 'NewsArticle' | 'BlogPosting' | 'TechArticle';
  path: string;
  title: string;
  description: string;
  /** Absolute URL; the site's preview image when missing. */
  image?: string | null;
  publishedAt: Date | string | null;
  updatedAt: Date | string;
  author?: string | null;
};

export function articleLd(origin: string, article: ArticleInput): JsonLd {
  const published = article.publishedAt ?? article.updatedAt;
  const organization = { '@type': 'Organization', name: PUBLISHER, url: `${origin}/` };
  return {
    '@type': article.type,
    headline: article.title,
    description: article.description,
    image: [article.image || `${origin}${OG_IMAGE.path}`],
    datePublished: iso(published),
    // Publishing a draft can leave the edit a few milliseconds before it.
    dateModified: iso(new Date(article.updatedAt) > new Date(published) ? article.updatedAt : published),
    author: article.author ? { '@type': 'Person', name: article.author } : organization,
    publisher: { ...organization, logo: { '@type': 'ImageObject', url: `${origin}/icon-512.png` } },
    mainEntityOfPage: `${origin}${article.path}`,
    inLanguage: 'es',
  };
}

/** `trail`: pages after the home page, in order. */
export function breadcrumbLd(origin: string, trail: { name: string; path: string }[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Inicio', path: '/' }, ...trail].map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

export function faqLd(questions: { question: string; answer: string }[]): JsonLd {
  return {
    '@type': 'FAQPage',
    mainEntity: questions.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
}
