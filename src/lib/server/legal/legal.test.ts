import { describe, expect, it } from 'vitest';
import { LOCALES, localeFromPath, localizePath, stripLocale } from '$lib/i18n/core';
import { LEGAL_PAGES } from '$lib/legal';
import { metaDescription } from '$lib/seo';
import { NOTICE_COOKIE } from '../notice-cookie';
import { SECURE_SESSION_COOKIE } from '../session-cookie';
import { CHALLENGE_COOKIE } from '../two-factor/cookie';
import { LEGAL_TEXTS, withContact } from './index';

const KNOWN_PATHS = [...LEGAL_PAGES.map((page) => `/${page}`), '/cuenta'];

describe.each(LOCALES)('legal texts (%s)', (locale) => {
  it.each(LEGAL_PAGES)('%s is complete and links to pages that exist, in its language', (page) => {
    const text = LEGAL_TEXTS[page].text[locale];
    expect(metaDescription(text.description)).toBe(text.description);
    // Every {{value}} is filled in.
    const body = withContact(text.body, 'example.com');
    expect(body).not.toContain('{{');
    expect(body).toContain('(mailto:contacto@example.com)');
    for (const [, path] of text.body.matchAll(/\]\((\/[^)]*)\)/g)) {
      expect(localeFromPath(path)).toBe(locale);
      expect(KNOWN_PATHS).toContain(stripLocale(path));
    }
  });

  it('has the same sections in every language', () => {
    for (const page of LEGAL_PAGES) {
      const headings = (body: string) => body.match(/^#+ /gm);
      expect(headings(LEGAL_TEXTS[page].text[locale].body)).toEqual(headings(LEGAL_TEXTS[page].text.es.body));
    }
  });

  it('names every cookie the website sets', () => {
    for (const name of [SECURE_SESSION_COOKIE, CHALLENGE_COOKIE, NOTICE_COOKIE]) {
      expect(LEGAL_TEXTS.cookies.text[locale].body).toContain(`\`${name}\``);
    }
  });

  it('is served at a path with its language', () => {
    for (const page of LEGAL_PAGES) expect(localeFromPath(localizePath(`/${page}`, locale))).toBe(locale);
  });
});
