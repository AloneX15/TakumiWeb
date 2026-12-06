import { cached } from './cache';

/**
 * Minecraft and mod loader versions for the private instance form. Same sources and rules as Takumi Launcher
 * (`minecraft-resolver/src/meta.rs`, `launcher/src-tauri/src/forge.rs`), so what an organizer picks is what the
 * launcher can install. Answers are cached for an hour; a failing source just leaves the list empty.
 */

const MOJANG = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
/**
 * Fabric's official mirror comes second: some networks cannot reach meta.fabricmc.net (Cloudflare addresses blocked
 * by a few ISPs), while meta2 answers the same API.
 */
const FABRIC = ['https://meta.fabricmc.net/v2/versions/loader/', 'https://meta2.fabricmc.net/v2/versions/loader/'];
const QUILT = ['https://meta.quiltmc.org/v3/versions/loader/'];
const FORGE_VERSIONS = 'https://files.minecraftforge.net/net/minecraftforge/forge/maven-metadata.json';
const FORGE_PROMOTIONS = 'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json';
const NEOFORGE = 'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge';
const TTL = 60 * 60 * 1000;
const VERSION = /^[0-9A-Za-z][0-9A-Za-z._+ -]{0,63}$/;

export type MinecraftVersion = { id: string; type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha' };
export type LoaderVersion = { version: string; stable: boolean };

async function getJson<T>(url: string, timeoutMs = 10_000): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** Mirrors that just failed are tried last for a while, so every form does not wait for the same timeout. */
const failedUntil = new Map<string, number>();
const MIRROR_PENALTY_MS = 10 * 60 * 1000;

/** The first mirror that answers. All but the last get a short timeout so the form does not hang. */
async function getJsonFrom<T>(bases: string[], path: string): Promise<T> {
  const now = Date.now();
  const ordered = [...bases].sort((a, b) => Number((failedUntil.get(a) ?? 0) > now) - Number((failedUntil.get(b) ?? 0) > now));
  let last: unknown;
  for (const [i, base] of ordered.entries()) {
    try {
      const value = await getJson<T>(base + path, i === ordered.length - 1 ? 10_000 : 5_000);
      failedUntil.delete(base);
      return value;
    } catch (error) {
      failedUntil.set(base, Date.now() + MIRROR_PENALTY_MS);
      last = error;
    }
  }
  throw last;
}

/** Every Minecraft version, newest first. */
export function minecraftVersions() {
  return cached('versions:minecraft', TTL, async () => {
    const manifest = await getJson<{ versions: { id: string; type: MinecraftVersion['type'] }[] }>(MOJANG);
    return manifest.versions.filter((v) => VERSION.test(v.id)).map((v) => ({ id: v.id, type: v.type }));
  });
}

/** Versions of `loader` for Minecraft `minecraft`, newest first (empty for vanilla or when there are none). */
export function loaderVersions(loader: string, minecraft: string): Promise<LoaderVersion[]> {
  if (!VERSION.test(minecraft)) return Promise.resolve([]);
  switch (loader) {
    case 'fabric':
    case 'quilt':
      return cached(`versions:${loader}:${minecraft}`, TTL, () => metaVersions(loader === 'fabric' ? FABRIC : QUILT, minecraft));
    case 'forge':
      return cached(`versions:forge:${minecraft}`, TTL, () => forgeVersions(minecraft));
    case 'neoforge':
      return cached(`versions:neoforge:${minecraft}`, TTL, () => neoforgeVersions(minecraft));
    default:
      return Promise.resolve([]);
  }
}

async function metaVersions(bases: string[], minecraft: string) {
  const list = await getJsonFrom<{ loader: { version: string } }[]>(bases, encodeURIComponent(minecraft));
  // Not the `stable` flag of Fabric's API: it is only true for the newest release, so every earlier release would
  // look like a beta. A beta is a version with a pre-release suffix ("-beta.1", "-rc.2"), as in the launcher. Quilt
  // does not list newest first either.
  return list
    .map(({ loader }) => ({ version: loader.version, stable: !loader.version.includes('-') }))
    .filter((v) => VERSION.test(v.version))
    .sort((a, b) => compareVersions(b.version, a.version));
}

/** Orders "0.24.0" > "0.20.0-beta.9" > "0.9.1": numbers compared as numbers, a pre-release below its release. */
export function compareVersions(a: string, b: string) {
  const [mainA, preA] = splitPre(a);
  const [mainB, preB] = splitPre(b);
  const byMain = compareParts(mainA, mainB);
  if (byMain !== 0) return byMain;
  if (preA === null || preB === null) return preA === preB ? 0 : preA === null ? 1 : -1;
  return compareParts(preA, preB);
}

function splitPre(version: string): [string, string | null] {
  const plain = version.split('+')[0];
  const dash = plain.indexOf('-');
  return dash === -1 ? [plain, null] : [plain.slice(0, dash), plain.slice(dash + 1)];
}

function compareParts(a: string, b: string) {
  const left = a.split('.');
  const right = b.split('.');
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const x = left[i] ?? '0';
    const y = right[i] ?? '0';
    const nx = /^\d+$/.test(x) ? Number(x) : NaN;
    const ny = /^\d+$/.test(y) ? Number(y) : NaN;
    const diff = !Number.isNaN(nx) && !Number.isNaN(ny) ? nx - ny : x.localeCompare(y);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

async function forgeVersions(minecraft: string) {
  const [all, promotions] = await Promise.all([
    getJson<Record<string, string[]>>(FORGE_VERSIONS),
    getJson<{ promos: Record<string, string> }>(FORGE_PROMOTIONS),
  ]);
  const build = promotions.promos[`${minecraft}-recommended`];
  const recommended = build ? `${minecraft}-${build}` : null;
  return [...(all[minecraft] ?? [])]
    .reverse()
    .filter((v) => VERSION.test(v))
    .map((version) => ({ version, stable: !!recommended && version.startsWith(recommended) }));
}

/** NeoForge numbers its builds after the Minecraft version: 1.21.1 → 21.1.x, 26.1 → 26.1.0.x. */
export function neoforgePrefix(minecraft: string) {
  const parts = minecraft.split('.');
  if (!parts.every((p) => /^\d+$/.test(p))) return null;
  if (parts[0] === '1') {
    if (parts.length === 2) return `${parts[1]}.0.`;
    if (parts.length === 3) return `${parts[1]}.${parts[2]}.`;
    return null;
  }
  if (parts.length === 2) return `${parts[0]}.${parts[1]}.0.`;
  if (parts.length === 3) return `${parts[0]}.${parts[1]}.${parts[2]}.`;
  return null;
}

async function neoforgeVersions(minecraft: string) {
  const prefix = neoforgePrefix(minecraft);
  if (!prefix) return [];
  const listing = await getJson<{ versions: string[] }>(NEOFORGE);
  return listing.versions
    .filter((v) => v.startsWith(prefix) && VERSION.test(v))
    .reverse()
    .map((version) => ({ version, stable: !version.includes('-') }));
}
