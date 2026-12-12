/**
 * The website's language in components: `i18n.m` (texts), `i18n.path()` (links) and the date formats, all for the
 * language of the current URL. Read them in markup or `$derived`, so they follow the page.
 */
import { page } from '$app/state';
import { formatDateIn, formatDateTimeIn, localeFromPath, localizePath, type Locale } from './core';
import { en } from './en';
import { es, type Messages } from './es';
import { translateServerMessage } from './server-messages';

export * from './core';
export type { Messages };

export const MESSAGES: Record<Locale, Messages> = { es, en };

export const i18n = {
  get locale(): Locale {
    return localeFromPath(page.url.pathname);
  },
  get m(): Messages {
    return MESSAGES[this.locale];
  },
  /** A site path (written in Spanish, as the routes are) in the current language. */
  path(path: string) {
    return localizePath(path, this.locale);
  },
  date(value: Date | string | null | undefined) {
    return formatDateIn(this.locale, value);
  },
  dateTime(value: Date | string | null | undefined) {
    return formatDateTimeIn(this.locale, value);
  },
  /** A message from the server, in the current language. */
  server(message: string | null | undefined) {
    return message ? translateServerMessage(message, this.locale) : '';
  },
};
