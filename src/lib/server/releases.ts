import { and, eq, inArray, sql } from 'drizzle-orm';
import { checkUrl, checkVersion } from '$lib/validation';
import { MAIN_KIND } from '$lib/downloads';
import { invalidateContent } from './cache';
import { db } from './db';
import { releaseAssets, releases, type ReleaseChannel, type ReleasePlatform } from './db/schema';

export type ReleaseInput = {
  version: string;
  channel: ReleaseChannel;
  notes: string;
  downloadUrl: string;
  fileName: string | null;
  fileSize: number | null;
  sha256: string | null;
  githubUrl: string | null;
  publish: boolean;
};

export { checkUrl };

export function validateRelease(input: ReleaseInput): string | null {
  return (
    checkVersion(input.version) ??
    (input.downloadUrl ? checkUrl(input.downloadUrl, 'Enlace de descarga') : 'Falta el enlace de descarga.') ??
    checkUrl(input.githubUrl, 'Enlace de GitHub') ??
    (input.sha256 && !/^[a-f0-9]{64}$/i.test(input.sha256) ? 'SHA-256 no válido (64 caracteres hexadecimales).' : null) ??
    (input.fileSize !== null && (!Number.isSafeInteger(input.fileSize) || input.fileSize < 0)
      ? 'Tamaño de archivo no válido.'
      : null)
  );
}

/**
 * True when `input` would point an already published version at a different installer. Launchers
 * and visitors may already have downloaded the original, so a new build needs a new version.
 */
export async function changesPublishedInstaller(input: ReleaseInput) {
  const [existing] = await db.select().from(releases).where(eq(releases.version, input.version)).limit(1);
  if (!existing?.publishedAt) return false;
  const sameHash = (existing.sha256 ?? '') === (input.sha256?.toLowerCase() ?? '');
  return existing.downloadUrl !== input.downloadUrl || !sameHash;
}

/** Create or update a release by version. Publishing keeps the original publish date. */
export async function upsertRelease(input: ReleaseInput) {
  const [existing] = await db.select().from(releases).where(eq(releases.version, input.version)).limit(1);
  const values = {
    version: input.version,
    channel: input.channel,
    notes: input.notes,
    downloadUrl: input.downloadUrl,
    fileName: input.fileName,
    fileSize: input.fileSize,
    sha256: input.sha256?.toLowerCase() ?? null,
    githubUrl: input.githubUrl,
    publishedAt: input.publish ? (existing?.publishedAt ?? new Date()) : null,
  };
  if (existing) {
    const [row] = await db.update(releases).set(values).where(eq(releases.id, existing.id)).returning();
    invalidateContent();
    return { release: row, created: false };
  }
  const [row] = await db.insert(releases).values(values).returning();
  invalidateContent();
  return { release: row, created: true };
}

// Installers for other platforms ------------------------------------------------------------------------------------

export type AssetInput = {
  platform: ReleasePlatform;
  kind: string;
  fileName: string;
  downloadUrl: string;
  fileSize: number | null;
  sha256: string | null;
};

export const PLATFORMS: readonly ReleasePlatform[] = ['windows', 'macos', 'linux'];
const KIND = /^[a-z0-9][a-z0-9-]{0,19}$/;
const MAX_ASSETS = 10;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * The optional `assets` of POST /api/releases: [{ platform, kind, file_name, download_url, file_size?, sha256? }].
 * `kind` names the file in its download URL (/descargas/<version>/descargar/<kind>), so it is unique per release.
 */
export function parseAssets(value: unknown): { assets: AssetInput[] } | { error: string } {
  if (value === undefined || value === null) return { assets: [] };
  if (!Array.isArray(value) || value.length > MAX_ASSETS) {
    return { error: `assets debe ser una lista de hasta ${MAX_ASSETS} archivos.` };
  }
  const assets: AssetInput[] = [];
  for (const [index, item] of value.entries()) {
    const label = `assets[${index}]`;
    if (!item || typeof item !== 'object') return { error: `${label}: no es un objeto.` };
    const raw = item as Record<string, unknown>;
    const platform = text(raw.platform) as ReleasePlatform;
    if (!PLATFORMS.includes(platform)) return { error: `${label}: plataforma no válida (windows, macos o linux).` };
    const kind = text(raw.kind).toLowerCase();
    if (!KIND.test(kind)) return { error: `${label}: tipo no válido (minúsculas, números y guiones; p. ej. dmg).` };
    if (kind === MAIN_KIND) return { error: `${label}: el tipo «${MAIN_KIND}» es el instalador principal de Windows (download_url).` };
    if (assets.some((a) => a.kind === kind)) return { error: `${label}: el tipo «${kind}» está repetido.` };
    const fileName = text(raw.file_name);
    if (!fileName || fileName.length > 200) return { error: `${label}: falta el nombre del archivo.` };
    const downloadUrl = text(raw.download_url);
    const urlProblem = downloadUrl ? checkUrl(downloadUrl, `${label}: enlace de descarga`) : `${label}: falta el enlace de descarga.`;
    if (urlProblem) return { error: urlProblem };
    const sha256 = text(raw.sha256).toLowerCase() || null;
    if (sha256 && !/^[a-f0-9]{64}$/.test(sha256)) return { error: `${label}: SHA-256 no válido.` };
    const size = raw.file_size;
    const fileSize = typeof size === 'number' ? size : typeof size === 'string' && size ? Number(size) : null;
    if (fileSize !== null && (!Number.isSafeInteger(fileSize) || fileSize < 0)) {
      return { error: `${label}: tamaño de archivo no válido.` };
    }
    assets.push({ platform, kind, fileName, downloadUrl, fileSize, sha256 });
  }
  return { assets };
}

/**
 * The kind of the first asset that would change a file already published for this version (same rule as the main
 * installer), or null. New platforms can always be added to a published version.
 */
export async function changedPublishedAsset(version: string, assets: AssetInput[]) {
  if (!assets.length) return null;
  const [release] = await db.select().from(releases).where(eq(releases.version, version)).limit(1);
  if (!release?.publishedAt) return null;
  const existing = await db
    .select()
    .from(releaseAssets)
    .where(and(eq(releaseAssets.releaseId, release.id), inArray(releaseAssets.kind, assets.map((a) => a.kind))));
  for (const asset of assets) {
    const old = existing.find((row) => row.kind === asset.kind);
    if (old && (old.downloadUrl !== asset.downloadUrl || (old.sha256 ?? '') !== (asset.sha256 ?? ''))) return asset.kind;
  }
  return null;
}

/** Creates or updates the release's assets by kind (download counts are kept). Assets not listed are left alone. */
export async function upsertAssets(releaseId: string, assets: AssetInput[]) {
  if (!assets.length) return;
  await db
    .insert(releaseAssets)
    .values(assets.map((asset) => ({ releaseId, ...asset })))
    .onConflictDoUpdate({
      target: [releaseAssets.releaseId, releaseAssets.kind],
      set: {
        platform: sql`excluded.platform`,
        fileName: sql`excluded.file_name`,
        downloadUrl: sql`excluded.download_url`,
        fileSize: sql`excluded.file_size`,
        sha256: sql`excluded.sha256`,
      },
    });
  invalidateContent();
}
