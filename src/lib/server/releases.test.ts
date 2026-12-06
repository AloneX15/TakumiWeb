import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectPlatform, releaseDownloads } from '$lib/downloads';
import * as schema from './db/schema';

const client = new PGlite();
const testDb = drizzle(client, { schema });
vi.mock('./db', () => ({ db: testDb }));

const { changedPublishedAsset, parseAssets, upsertAssets, upsertRelease } = await import('./releases');
const { listPublishedReleases } = await import('./content');
const { invalidateContent } = await import('./cache');

const sha = (c: string) => c.repeat(64);
const dmg = {
  platform: 'macos',
  kind: 'dmg',
  file_name: 'TakumiLauncher_0.2.0_universal.dmg',
  download_url: 'https://github.com/AloneX15/TakumiLauncher/releases/download/v0.2.0/TakumiLauncher_0.2.0_universal.dmg',
  file_size: 9_000_000,
  sha256: sha('b'),
};
const appimage = { ...dmg, platform: 'linux', kind: 'appimage', file_name: 'takumi.AppImage', sha256: sha('c') };

function release(version: string, publish = true) {
  return upsertRelease({
    version,
    channel: 'stable',
    notes: '',
    downloadUrl: `https://github.com/AloneX15/TakumiLauncher/releases/download/v${version}/setup.exe`,
    fileName: 'setup.exe',
    fileSize: 3_000_000,
    sha256: sha('a'),
    githubUrl: null,
    publish,
  });
}

beforeAll(async () => {
  await migrate(testDb, { migrationsFolder: 'drizzle' });
});

beforeEach(async () => {
  await testDb.delete(schema.releases);
  invalidateContent();
});

describe('parseAssets', () => {
  it('accepts no assets and a valid list', () => {
    expect(parseAssets(undefined)).toEqual({ assets: [] });
    const parsed = parseAssets([dmg, { ...appimage, kind: 'AppImage', sha256: sha('C') }]);
    expect('assets' in parsed && parsed.assets.map((a) => [a.platform, a.kind, a.sha256])).toEqual([
      ['macos', 'dmg', sha('b')],
      ['linux', 'appimage', sha('c')],
    ]);
  });

  it.each([
    ['not a list', { kind: 'dmg' }],
    ['unknown platform', [{ ...dmg, platform: 'android' }]],
    ['bad kind', [{ ...dmg, kind: '../x' }]],
    ['reserved kind', [{ ...dmg, kind: 'setup' }]],
    ['repeated kind', [dmg, dmg]],
    ['no file name', [{ ...dmg, file_name: '' }]],
    ['http url', [{ ...dmg, download_url: 'http://example.com/a.dmg' }]],
    ['bad sha256', [{ ...dmg, sha256: 'xyz' }]],
    ['negative size', [{ ...dmg, file_size: -1 }]],
    ['too many', Array.from({ length: 11 }, (_, i) => ({ ...dmg, kind: `k${i}` }))],
  ])('rejects %s', (_, value) => {
    expect(parseAssets(value)).toHaveProperty('error');
  });
});

describe('assets of a release', () => {
  const parse = (value: unknown) => {
    const parsed = parseAssets(value);
    if ('error' in parsed) throw new Error(parsed.error);
    return parsed.assets;
  };

  it('are listed with the release, Windows first, and keep their download counts on re-publish', async () => {
    const { release: row } = await release('0.2.0');
    await upsertAssets(row.id, parse([appimage, dmg]));
    await testDb.update(schema.releaseAssets).set({ downloads: 7 });
    await upsertAssets(row.id, parse([dmg]));

    const [listed] = await listPublishedReleases();
    expect(listed.assets.map((a) => [a.platform, a.kind, a.downloads])).toEqual([
      ['macos', 'dmg', 7],
      ['linux', 'appimage', 7],
    ]);
    expect(releaseDownloads(listed).map((d) => [d.platform, d.href])).toEqual([
      ['windows', '/descargas/0.2.0/descargar'],
      ['macos', '/descargas/0.2.0/descargar/dmg'],
      ['linux', '/descargas/0.2.0/descargar/appimage'],
    ]);
  });

  it('cannot change a file of a published release, but can add platforms', async () => {
    const { release: row } = await release('0.2.0');
    await upsertAssets(row.id, parse([dmg]));
    expect(await changedPublishedAsset('0.2.0', parse([dmg]))).toBeNull();
    expect(await changedPublishedAsset('0.2.0', parse([appimage]))).toBeNull();
    expect(await changedPublishedAsset('0.2.0', parse([{ ...dmg, sha256: sha('d') }]))).toBe('dmg');
  });

  it('can change files while the release is a draft', async () => {
    const { release: row } = await release('0.3.0', false);
    await upsertAssets(row.id, parse([dmg]));
    expect(await changedPublishedAsset('0.3.0', parse([{ ...dmg, sha256: sha('d') }]))).toBeNull();
  });

  it('are deleted with their release', async () => {
    const { release: row } = await release('0.2.0');
    await upsertAssets(row.id, parse([dmg, appimage]));
    await testDb.delete(schema.releases);
    expect(await testDb.select().from(schema.releaseAssets)).toHaveLength(0);
  });
});

describe('detectPlatform', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36', '', 'windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', 'MacIntel', 'macos'],
    ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36', 'Linux x86_64', 'linux'],
    ['Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', '', 'linux'],
    ['Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36', 'Linux armv8l', null],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 'iPhone', null],
  ])('%s', (ua, hint, expected) => {
    expect(detectPlatform(ua, hint)).toBe(expected);
  });
});
