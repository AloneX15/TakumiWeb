import { json } from '@sveltejs/kit';
import { releaseDownloads } from '$lib/downloads';
import { latestRelease } from '$lib/server/content';
import { apiError } from '$lib/server/guards';
import type { RequestHandler } from './$types';

/**
 * GET /api/releases/latest?channel=stable|beta
 * -> { version, channel, notes, published_at, download_url, page_url, sha256, file_size, assets } or 404.
 * The launcher compares `version` with its own to show the update notice. `download_url`, `sha256` and `file_size`
 * are the Windows installer (what launchers 0.1.0 know); `assets` lists every file, Windows included:
 * [{ platform: "windows" | "macos" | "linux", kind, file_name, file_size, sha256, download_url }].
 */
export const GET: RequestHandler = async ({ url, setHeaders }) => {
  const channel = url.searchParams.get('channel') === 'beta' ? 'beta' : 'stable';
  const release = await latestRelease(channel);
  if (!release) return apiError(404, 'Todavía no hay ninguna versión publicada.');

  setHeaders({ 'cache-control': 'public, max-age=60' });
  return json({
    version: release.version,
    channel: release.channel,
    notes: release.notes,
    published_at: release.publishedAt?.toISOString() ?? null,
    download_url: new URL(`/descargas/${release.version}/descargar`, url.origin).href,
    page_url: new URL('/descargas', url.origin).href,
    sha256: release.sha256,
    file_size: release.fileSize,
    assets: releaseDownloads(release).map((file) => ({
      platform: file.platform,
      kind: file.kind,
      file_name: file.fileName,
      file_size: file.fileSize,
      sha256: file.sha256,
      download_url: new URL(file.href, url.origin).href,
    })),
  });
};
