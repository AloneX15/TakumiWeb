/**
 * Shared pieces for search engines and link previews: site names, text helpers and schema.org objects.
 * Everything takes the site's origin as an argument, so the domain is never written here. Safe for the browser.
 */
import { PLATFORM_NAMES, type Platform } from './downloads';
import { localizePath, type Locale } from './i18n/core';
import { en } from './i18n/en';
import { es } from './i18n/es';

const TEXTS = { es, en };

export const SITE_NAME = 'Takumi Launcher';
export const PUBLISHER = 'TakumiStudios';
/** Public signature of every news post: the usernames of the people who write them are only shown in the admin panel. */
export const NEWS_BYLINE = 'TakumiLauncher';
export const GITHUB_URL = 'https://github.com/AloneX15/TakumiLauncher';
/** Default link preview image (static/og.png); its alt text is in the messages (meta.ogImageAlt). */
export const OG_IMAGE = { path: '/og.png', width: 1200, height: 630 };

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
  '/[legal=legal]',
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

/** One site in two languages. */
export function websiteLd(origin: string): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    name: SITE_NAME,
    alternateName: ['Takumi', 'TakumiLauncher'],
    url: `${origin}/`,
    inLanguage: ['es', 'en'],
    publisher: { '@id': `${origin}/#organization` },
  };
}

type ReleaseSummary = { version: string; publishedAt: Date | string | null; downloads: { platform: Platform }[] };

export function softwareLd(origin: string, release: ReleaseSummary, locale: Locale): JsonLd {
  const platforms = [...new Set(release.downloads.map((d) => PLATFORM_NAMES[d.platform]))];
  return {
    '@type': 'SoftwareApplication',
    '@id': `${origin}/#software`,
    name: SITE_NAME,
    description: TEXTS[locale].meta.siteDescription,
    url: origin + localizePath('/', locale),
    image: `${origin}/icon-512.png`,
    applicationCategory: 'GameApplication',
    operatingSystem: platforms.join(', '),
    softwareVersion: release.version,
    ...(release.publishedAt && { dateModified: iso(release.publishedAt) }),
    downloadUrl: origin + localizePath('/descargas', locale),
    inLanguage: ['es', 'en'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    publisher: { '@id': `${origin}/#organization` },
  };
}

type ArticleInput = {
  type: 'NewsArticle' | 'BlogPosting' | 'TechArticle';
  /** The page's own path, with its language prefix. */
  path: string;
  /** Language of the text (news posts are written in Spanish on every page). */
  locale: Locale;
  title: string;
  description: string;
  /** Absolute URL; the site's preview image when missing. */
  image?: string | null;
  publishedAt: Date | string | null;
  updatedAt: Date | string;
  /** Team that signs the article; the publisher when missing. */
  author?: string;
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
    author: article.author ? { ...organization, name: article.author } : organization,
    publisher: { ...organization, logo: { '@type': 'ImageObject', url: `${origin}/icon-512.png` } },
    mainEntityOfPage: `${origin}${article.path}`,
    inLanguage: article.locale,
  };
}

/** `trail`: pages after the home page, in order, with their language prefix. */
export function breadcrumbLd(origin: string, locale: Locale, trail: { name: string; path: string }[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: TEXTS[locale].meta.home, path: localizePath('/', locale) }, ...trail].map((item, index) => ({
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
