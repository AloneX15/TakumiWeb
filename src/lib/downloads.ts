/**
 * The files a visitor can download for a release, for the API and the pages. The main installer of a release
 * (its own columns) is the Windows one; the others come from `release_assets`. Safe for the browser.
 */

export type Platform = 'windows' | 'macos' | 'linux';

/** Kind of the main (Windows) installer. Reserved: no asset can use it. */
export const MAIN_KIND = 'setup';

export type Download = {
  platform: Platform;
  kind: string;
  fileName: string | null;
  fileSize: number | null;
  sha256: string | null;
  /** Relative URL that counts the download and redirects to the file. */
  href: string;
};

type ReleaseLike = {
  version: string;
  fileName: string | null;
  fileSize: number | null;
  sha256: string | null;
  assets?: { platform: Platform; kind: string; fileName: string; fileSize: number | null; sha256: string | null }[];
};

export function releaseDownloads(release: ReleaseLike): Download[] {
  const base = `/descargas/${encodeURIComponent(release.version)}/descargar`;
  return [
    {
      platform: 'windows',
      kind: MAIN_KIND,
      fileName: release.fileName,
      fileSize: release.fileSize,
      sha256: release.sha256,
      href: base,
    },
    ...(release.assets ?? []).map((asset) => ({
      platform: asset.platform,
      kind: asset.kind,
      fileName: asset.fileName,
      fileSize: asset.fileSize,
      sha256: asset.sha256,
      href: `${base}/${encodeURIComponent(asset.kind)}`,
    })),
  ];
}

export const PLATFORM_NAMES: Record<Platform, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };

/** What each kind of file is, for the download buttons. */
export function kindLabel(kind: string): string {
  switch (kind) {
    case MAIN_KIND:
      return 'Instalador (.exe)';
    case 'dmg':
      return '.dmg · Intel y Apple Silicon';
    case 'appimage':
      return 'AppImage · cualquier distribución';
    case 'deb':
      return '.deb · Ubuntu, Debian, Mint…';
    default:
      return `.${kind}`;
  }
}

/** Short name of a kind of file, for lists: ".exe", ".dmg", "AppImage"… */
export function shortKind(kind: string): string {
  if (kind === MAIN_KIND) return '.exe';
  if (kind === 'appimage') return 'AppImage';
  return `.${kind}`;
}

/** The visitor's platform from the browser, or null when it is not a desktop one we build for. */
export function detectPlatform(userAgent: string, platformHint = ''): Platform | null {
  const value = `${platformHint} ${userAgent}`.toLowerCase();
  if (/android|iphone|ipad|ipod/.test(value)) return null;
  if (/windows|win32|win64/.test(value)) return 'windows';
  if (value.includes('mac')) return 'macos';
  if (value.includes('linux') || value.includes('x11')) return 'linux';
  return null;
}
