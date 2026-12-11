import { describe, expect, it } from 'vitest';
import { articleLd, breadcrumbLd, escapeXml, htmlToText, jsonLdScript, metaDescription } from './seo';
import { GUIDES } from './server/guides';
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
  const base = { type: 'NewsArticle', path: '/noticias/x', title: 'X', description: 'x' } as const;

  it('uses absolute URLs and never a modification before the publication', () => {
    const published = new Date('2026-01-02T00:00:00Z');
    const ld = articleLd(ORIGIN, { ...base, publishedAt: published, updatedAt: new Date('2026-01-01T00:00:00Z') });
    expect(ld.dateModified).toBe(published.toISOString());
    expect(ld.image).toEqual([`${ORIGIN}/og.png`]);
    expect(ld.mainEntityOfPage).toBe(`${ORIGIN}/noticias/x`);
  });
});

describe('breadcrumbLd', () => {
  it('starts at the home page', () => {
    const ld = breadcrumbLd(ORIGIN, [{ name: 'Guías', path: '/guias' }]);
    expect(ld.itemListElement).toMatchObject([
      { position: 1, name: 'Inicio', item: `${ORIGIN}/` },
      { position: 2, name: 'Guías', item: `${ORIGIN}/guias` },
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
  it('have unique valid slugs, full descriptions and links to guides that exist', () => {
    const slugs = GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const guide of GUIDES) {
      expect(checkSlug(guide.slug)).toBeNull();
      expect(metaDescription(guide.description)).toBe(guide.description);
      for (const [, slug] of guide.body.matchAll(/\]\(\/guias\/([^)]+)\)/g)) expect(slugs).toContain(slug);
    }
  });
});
