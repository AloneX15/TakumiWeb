import { describe, expect, it } from 'vitest';
import { localeFromPath, localizePath, routePath, stripLocale } from './core';

describe('localeFromPath', () => {
  it('is English only under /en', () => {
    expect(localeFromPath('/')).toBe('es');
    expect(localeFromPath('/en')).toBe('en');
    expect(localeFromPath('/en/descargas')).toBe('en');
    expect(localeFromPath('/english')).toBe('es');
    expect(localeFromPath('/noticias/en')).toBe('es');
  });
});

describe('stripLocale', () => {
  it('removes the prefix', () => {
    expect(stripLocale('/en')).toBe('/');
    expect(stripLocale('/en/guias/x')).toBe('/guias/x');
    expect(stripLocale('/guias/x')).toBe('/guias/x');
  });
});

describe('routePath', () => {
  it('serves /en/… with the same routes', () => {
    expect(routePath('/en')).toBe('/');
    expect(routePath('/en/login/verificacion')).toBe('/login/verificacion');
    expect(routePath('/api/news')).toBe('/api/news');
  });

  it('does not serve the API, search engine files, downloads or untranslated areas under /en', () => {
    for (const path of [
      '/en/api',
      '/en/api/launcher/login',
      '/en/robots.txt',
      '/en/sitemap.xml',
      '/en/noticias/rss.xml',
      '/en/descargas/1.0.0/descargar',
      '/en/admin',
      '/en/instancias/x',
    ]) {
      expect(routePath(path)).toBeNull();
    }
  });
});

describe('localizePath', () => {
  it('adds the prefix in English and keeps query and hash', () => {
    expect(localizePath('/', 'en')).toBe('/en');
    expect(localizePath('/noticias?categoria=blog#x', 'en')).toBe('/en/noticias?categoria=blog#x');
    expect(localizePath('/login?next=%2Fcuenta', 'en')).toBe('/en/login?next=%2Fcuenta');
  });

  it('goes back to Spanish from an English path', () => {
    expect(localizePath('/en', 'es')).toBe('/');
    expect(localizePath('/en/guias?x=1', 'es')).toBe('/guias?x=1');
    expect(localizePath('/en/guias', 'en')).toBe('/en/guias');
  });

  it('leaves alone what is not a translated page', () => {
    expect(localizePath('https://example.com/', 'en')).toBe('https://example.com/');
    expect(localizePath('//example.com/x', 'en')).toBe('//example.com/x');
    expect(localizePath('#top', 'en')).toBe('#top');
    expect(localizePath('/api/news', 'en')).toBe('/api/news');
    expect(localizePath('/sitemap.xml', 'en')).toBe('/sitemap.xml');
    expect(localizePath('/admin/usuarios', 'en')).toBe('/admin/usuarios');
  });
});
