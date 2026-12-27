import { describe, expect, it } from 'vitest';
import { NEWS_BYLINE, articleLd, breadcrumbLd, escapeXml, htmlToText, jsonLdScript, metaDescription } from './seo';
import { LOCALES, localeFromPath, localizePath } from './i18n/core';
import { GUIDES, findGuide, guidePaths } from './server/guides';
import { newest, renderSitemap } from './server/sitemap';
import { checkSlug } from './validation';

const ORIGIN = 'https://example.com';

describe('metaDescription', () => {
  it('keeps short text and collapses spaces', () => {
    expect(metaDescription('  Hola\n  mundo ')).toBe('Hola mundo');
  });

  it('cuts long text at a word', () => {
    const result = metaDescription('palabra, '.repeat(50));
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result).toMatch(/palabra…$/);
  });
});

describe('htmlToText', () => {
  it('drops tags and decodes entities once', () => {
    expect(htmlToText('<h2>Hola</h2><p>a &amp;lt; b &amp; c</p>')).toBe('Hola a &lt; b & c');
  });
});

describe('jsonLdScript', () => {
  it('cannot be closed or extended from a title', () => {
    const title = '</script><script>alert(1)</script><!--';
    const html = jsonLdScript([{ '@type': 'Thing', name: title }]);
    expect(html.match(/</g)).toHaveLength(2);
    const json = html.slice(html.indexOf('>') + 1, html.lastIndexOf('<'));
    expect(JSON.parse(json)['@graph'][0].name).toBe(title);
  });
});

describe('articleLd', () => {
  const base = { type: 'NewsArticle', path: '/noticias/x', locale: 'es', title: 'X', description: 'x' } as const;

  it('uses absolute URLs and never a modification before the publication', () => {
    const published = new Date('2026-01-02T00:00:00Z');
    const ld = articleLd(ORIGIN, { ...base, publishedAt: published, updatedAt: new Date('2026-01-01T00:00:00Z') });
    expect(ld.dateModified).toBe(published.toISOString());
    expect(ld.image).toEqual([`${ORIGIN}/og.png`]);
    expect(ld.mainEntityOfPage).toBe(`${ORIGIN}/noticias/x`);
    expect(ld.inLanguage).toBe('es');
  });

  it('is signed by a team, never by a person', () => {
    const date = new Date('2026-01-02T00:00:00Z');
    const ld = articleLd(ORIGIN, { ...base, publishedAt: date, updatedAt: date, author: NEWS_BYLINE });
    expect(ld.author).toEqual({ '@type': 'Organization', name: 'TakumiLauncher', url: `${ORIGIN}/` });
  });
});

describe('breadcrumbLd', () => {
  it('starts at the home page of its language', () => {
    expect(breadcrumbLd(ORIGIN, 'es', [{ name: 'Guías', path: '/guias' }]).itemListElement).toMatchObject([
      { position: 1, name: 'Inicio', item: `${ORIGIN}/` },
      { position: 2, name: 'Guías', item: `${ORIGIN}/guias` },
    ]);
    expect(breadcrumbLd(ORIGIN, 'en', [{ name: 'Guides', path: '/en/guias' }]).itemListElement).toMatchObject([
      { position: 1, name: 'Home', item: `${ORIGIN}/en` },
      { position: 2, name: 'Guides', item: `${ORIGIN}/en/guias` },
    ]);
  });
});

describe('sitemap', () => {
  it('lists absolute, escaped URLs with their date when there is one', () => {
    const xml = renderSitemap(ORIGIN, [{ path: '/a?b=1&c=2', lastModified: new Date(0) }, { path: '/login' }]);
    expect(xml).toContain(`<loc>${ORIGIN}/a?b=1&amp;c=2</loc><lastmod>1970-01-01T00:00:00.000Z</lastmod>`);
    expect(xml).toContain(`<url><loc>${ORIGIN}/login</loc></url>`);
  });

  it('picks the newest date', () => {
    expect(newest(null, new Date(5), undefined, new Date(9))).toEqual(new Date(9));
    expect(newest(null)).toBeNull();
  });

  it('removes characters XML does not allow', () => {
    expect(escapeXml('a\u0000\u0008<b> & "c"')).toBe('a&lt;b&gt; &amp; &quot;c&quot;');
  });
});

describe('guides', () => {
  it('have unique valid slugs, full descriptions and links to guides that exist, in every language', () => {
    const all = GUIDES.flatMap((g) => LOCALES.map((locale) => g.text[locale].slug));
    expect(new Set(all).size).toBe(all.length);
    for (const locale of LOCALES) {
      const slugs = GUIDES.map((g) => g.text[locale].slug);
      const prefix = localizePath('/guias/', locale).replace(/\//g, '\\/');
      for (const guide of GUIDES) {
        const text = guide.text[locale];
        expect(checkSlug(text.slug)).toBeNull();
        expect(metaDescription(text.description)).toBe(text.description);
        for (const [, slug] of text.body.matchAll(new RegExp(`\\]\\(${prefix}([^)#]+)\\)`, 'g'))) {
          expect(slugs).toContain(slug);
        }
        // Links inside the site stay in the guide's language.
        for (const [, path] of text.body.matchAll(/\]\((\/[^)]*)\)/g)) expect(localeFromPath(path)).toBe(locale);
      }
    }
  });

  it('send a slug of the other language to the same guide', () => {
    const [guide] = GUIDES;
    expect(findGuide(guide.text.es.slug, 'en')).toEqual({ redirect: guidePaths(guide).en });
    expect(findGuide(guide.text.en.slug, 'en')).toEqual({ guide });
    expect(findGuide('nope', 'es')).toBeNull();
  });
});
