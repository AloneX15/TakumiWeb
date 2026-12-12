/**
 * Languages of the website. The URL says the language: Spanish at the root (the URLs already indexed and shared stay
 * the same) and English under `/en`. `reroute` (src/hooks.ts) serves `/en/…` with the same routes, so a route never
 * deals with the prefix. Safe for the browser.
 */

export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'es';

/** BCP 47 tags for Intl and Open Graph. */
export const INTL_LOCALES: Record<Locale, string> = { es: 'es-ES', en: 'en-US' };
export const OG_LOCALES: Record<Locale, string> = { es: 'es_ES', en: 'en_US' };
/** Each language's name, written in that language (for the language switch). */
export const LOCALE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English' };

const PREFIX = '/en';

/**
 * Paths that exist in one language only: the API (its contract and messages do not change), the files for search
 * engines, the download links and the areas not translated yet (private instances and the admin panel).
 * `/en/…` versions of them are not served.
 */
const UNPREFIXED = [
  /^\/api(\/|$)/,
  /^\/(robots\.txt|sitemap\.xml)$/,
  /^\/noticias\/rss\.xml$/,
  /^\/descargas\/[^/]+\/descargar(\/|$)/,
  /^\/(admin|instancias)(\/|$)/,
];

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

export function localeFromPath(pathname: string): Locale {
  return pathname === PREFIX || pathname.startsWith(`${PREFIX}/`) ? 'en' : DEFAULT_LOCALE;
}

/** The path without its language prefix: `/en/noticias` → `/noticias`, `/en` → `/`. */
export function stripLocale(pathname: string): string {
  return localeFromPath(pathname) === 'en' ? pathname.slice(PREFIX.length) || '/' : pathname;
}

/** The route path behind a request path, or null when it is not served (see UNPREFIXED). */
export function routePath(pathname: string): string | null {
  if (localeFromPath(pathname) === DEFAULT_LOCALE) return pathname;
  const path = stripLocale(pathname);
  return UNPREFIXED.some((pattern) => pattern.test(path)) ? null : path;
}

/**
 * The same site path in `locale`. `path` is a path of the default language, with an optional query and hash;
 * anything else (full URLs, `#x`, `?x`, mailto…) is returned as it is.
 */
export function localizePath(path: string, locale: Locale): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const end = path.search(/[?#]/);
  const pathname = end === -1 ? path : path.slice(0, end);
  const rest = end === -1 ? '' : path.slice(end);
  const base = stripLocale(pathname);
  if (locale === DEFAULT_LOCALE || UNPREFIXED.some((pattern) => pattern.test(base))) return base + rest;
  return (base === '/' ? PREFIX : PREFIX + base) + rest;
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: Locale, options: Intl.DateTimeFormatOptions) {
  const key = locale + JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) dateFormats.set(key, (format = new Intl.DateTimeFormat(INTL_LOCALES[locale], options)));
  return format;
}

export function formatDateIn(locale: Locale, value: Date | string | null | undefined) {
  return value ? formatter(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value)) : '—';
}

export function formatDateTimeIn(locale: Locale, value: Date | string | null | undefined) {
  return value ? formatter(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
}
