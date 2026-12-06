import { env } from '$env/dynamic/private';
import { createHash } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db';
import { instanceAudit, instanceFiles, instanceReleases, privateInstances } from '../db/schema';
import { buildManifest, parseManifest, type ManifestFile } from './manifest';
import { signText } from './signing';
import { putBuffer } from './storage';

/**
 * Keeps the Takumi Gate jar of every private instance on the latest release, without the organizer doing anything.
 *
 * Takumi Gate publishes `takumi-gate.json` with each GitHub release (one jar per loader and Minecraft version). Every
 * hour the website reads it and, in each instance that has a `mods/takumi_gate-*.jar`:
 * - publishes a new signed version that is the last published one with only that jar swapped (unpublished draft
 *   changes and settings are never published by this), with `restart_required = false`: nobody is kicked, players
 *   get it the next time they start the game;
 * - swaps the jar in the draft too, so the organizer's next publish does not bring the old one back.
 * The organizer is told in the release notes and the history to update the jar of the event server as well.
 */

const DEFAULT_INDEX_URL = 'https://github.com/AloneX15/TakumiGate/releases/latest/download/takumi-gate.json';
const MAX_JAR_BYTES = 32 * 1024 * 1024;
const MAX_INDEX_BYTES = 256 * 1024;
const GATE_PATH = /^mods\/takumi_gate-[^/]+\.jar$/;
const GATE_FILE = /^takumi_gate-(fabric|forge|neoforge)-[A-Za-z0-9.+_-]+\.jar$/;
const SHA256 = /^[0-9a-f]{64}$/;

export type GateJar = { loaders: string[]; minecraft: string[]; version: string; file: string; url: string; sha256: string; size: number };
export type GateIndex = { tag: string; jars: GateJar[] };

function indexUrl() {
  const url = env.TAKUMI_GATE_INDEX_URL?.trim();
  return url && isSafeUrl(url) ? url : DEFAULT_INDEX_URL;
}

/** https, or http only for this computer (local tests). */
function isSafeUrl(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  } catch {
    return false;
  }
}

/** The index, or null when it is not a Takumi Gate index. Entries that do not look right are dropped. */
export function parseGateIndex(value: unknown): GateIndex | null {
  if (!value || typeof value !== 'object') return null;
  const root = value as Record<string, unknown>;
  if (root.format !== 1 || root.mod !== 'takumi_gate' || typeof root.tag !== 'string' || !Array.isArray(root.jars)) return null;
  const jars: GateJar[] = [];
  for (const raw of root.jars) {
    const jar = raw as Partial<GateJar>;
    const ok =
      Array.isArray(jar.loaders) &&
      jar.loaders.every((l) => typeof l === 'string') &&
      Array.isArray(jar.minecraft) &&
      jar.minecraft.every((v) => typeof v === 'string') &&
      typeof jar.version === 'string' &&
      typeof jar.file === 'string' &&
      GATE_FILE.test(jar.file) &&
      typeof jar.url === 'string' &&
      isSafeUrl(jar.url) &&
      typeof jar.sha256 === 'string' &&
      SHA256.test(jar.sha256) &&
      typeof jar.size === 'number' &&
      jar.size > 0 &&
      jar.size <= MAX_JAR_BYTES;
    if (ok) jars.push(jar as GateJar);
  }
  return { tag: root.tag.slice(0, 40), jars };
}

/** The jar for this loader and exact Minecraft version, if Takumi Gate has one. */
export function pickGateJar(index: GateIndex, loader: string, minecraft: string) {
  return index.jars.find((jar) => jar.loaders.includes(loader) && jar.minecraft.includes(minecraft)) ?? null;
}

export function isGatePath(path: string) {
  return GATE_PATH.test(path);
}

/**
 * The file list with every Takumi Gate jar replaced by `jar` (same policy as the one it replaces), or null when
 * there is no Gate jar or it already is that one.
 */
export function swapGate<T extends Pick<ManifestFile, 'path' | 'sha256' | 'size' | 'policy'>>(files: T[], jar: GateJar) {
  const gates = files.filter((f) => isGatePath(f.path));
  if (!gates.length) return null;
  const path = `mods/${jar.file}`;
  if (gates.length === 1 && gates[0].path === path && gates[0].sha256 === jar.sha256) return null;
  const replacement = { path, sha256: jar.sha256, size: jar.size, policy: gates[0].policy };
  return {
    files: [...files.filter((f) => !isGatePath(f.path)), replacement],
    replaced: gates.map((g) => g.path),
    replacement,
  };
}

async function fetchIndex(fetchImpl: typeof fetch) {
  const response = await fetchImpl(indexUrl(), { signal: AbortSignal.timeout(15_000), redirect: 'follow' });
  if (!response.ok) throw new Error(`índice de Takumi Gate: HTTP ${response.status}`);
  const text = await response.text();
  if (text.length > MAX_INDEX_BYTES) throw new Error('índice de Takumi Gate demasiado grande');
  const index = parseGateIndex(JSON.parse(text));
  if (!index) throw new Error('índice de Takumi Gate no válido');
  return index;
}

/** Downloads a jar into the blob store, checking its size and SHA-256 against the index. */
async function storeJar(jar: GateJar, fetchImpl: typeof fetch) {
  const response = await fetchImpl(jar.url, { signal: AbortSignal.timeout(60_000), redirect: 'follow' });
  if (!response.ok) throw new Error(`${jar.file}: HTTP ${response.status}`);
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.byteLength !== jar.size || createHash('sha256').update(data).digest('hex') !== jar.sha256) {
    throw new Error(`${jar.file}: no coincide con el índice`);
  }
  await putBuffer(data);
}

function notesFor(tag: string, jar: GateJar) {
  return (
    `Takumi Gate actualizado a ${tag} automáticamente. Los jugadores lo reciben la próxima vez que abran el juego. ` +
    `Actualiza también el servidor del evento con ${jar.file}: ${jar.url}`
  ).slice(0, 500);
}

let indexMemory: { at: number; index: Promise<GateIndex> } | null = null;

/** The index, read at most every 10 minutes: creating several instances in a row does not hit GitHub each time. */
function latestIndex(fetchImpl: typeof fetch) {
  if (fetchImpl !== fetch) return fetchIndex(fetchImpl);
  if (!indexMemory || Date.now() - indexMemory.at > 10 * 60 * 1000) {
    const index = fetchIndex(fetchImpl);
    indexMemory = { at: Date.now(), index };
    index.catch(() => {
      if (indexMemory?.index === index) indexMemory = null;
    });
  }
  return indexMemory.index;
}

/**
 * Puts the latest Takumi Gate jar for the instance's loader and Minecraft version in its draft `mods/` folder
 * (replacing any other Takumi Gate jar there). Used when an instance is created or its loader or Minecraft version
 * changes. Never throws: with no network, no jar for that version or a vanilla instance it just returns null and the
 * organizer can still upload the jar by hand. Returns the file name added.
 */
export async function installGate(
  instanceId: string,
  loader: string,
  minecraft: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  try {
    if (loader === 'vanilla') return null;
    const index = await latestIndex(fetchImpl);
    const jar = pickGateJar(index, loader, minecraft);
    if (!jar) return null;
    await storeJar(jar, fetchImpl);
    return await db.transaction(async (tx) => {
      const [instance] = await tx.select({ id: privateInstances.id }).from(privateInstances).where(eq(privateInstances.id, instanceId)).for('update');
      if (!instance) return null;
      const draft = await tx.select().from(instanceFiles).where(eq(instanceFiles.instanceId, instanceId));
      const swap = swapGate(draft, jar);
      const hasGate = draft.some((f) => isGatePath(f.path));
      if (hasGate && !swap) return jar.file; // already that jar
      if (swap) {
        for (const path of swap.replaced) {
          await tx.delete(instanceFiles).where(and(eq(instanceFiles.instanceId, instanceId), eq(instanceFiles.path, path)));
        }
        await tx.insert(instanceFiles).values({ instanceId, ...swap.replacement });
      } else {
        await tx.insert(instanceFiles).values({ instanceId, path: `mods/${jar.file}`, sha256: jar.sha256, size: jar.size, policy: 'enforced' });
      }
      await tx.update(privateInstances).set({ dirty: true, updatedAt: new Date() }).where(eq(privateInstances.id, instanceId));
      await tx.insert(instanceAudit).values({
        instanceId,
        userId: null,
        action: 'gate.add',
        detail: `Takumi Gate ${index.tag} (${jar.file}) añadido a mods/ automáticamente.`,
      });
      return jar.file;
    });
  } catch (error) {
    console.error(`[takumi] No se pudo añadir Takumi Gate a la instancia ${instanceId}:`, error);
    return null;
  }
}

export type GateUpdate = { instanceId: string; published: number | null; draft: boolean; file: string };

/**
 * Brings every private instance to the latest Takumi Gate. Safe to run often: instances already up to date are not
 * touched, and a jar that cannot be downloaded is retried next time. Returns what changed.
 */
export async function updateGateEverywhere(fetchImpl: typeof fetch = fetch): Promise<GateUpdate[]> {
  const index = await fetchIndex(fetchImpl);
  const stored = new Set<string>();
  const updates: GateUpdate[] = [];
  const instances = await db.select({ id: privateInstances.id }).from(privateInstances);
  for (const { id } of instances) {
    try {
      const update = await updateInstance(id, index, async (jar) => {
        if (stored.has(jar.sha256)) return;
        await storeJar(jar, fetchImpl);
        stored.add(jar.sha256);
      });
      if (update) updates.push(update);
    } catch (error) {
      console.error(`[takumi] No se pudo actualizar Takumi Gate en la instancia ${id}:`, error);
    }
  }
  if (updates.length) console.info(`[takumi] Takumi Gate ${index.tag} aplicado en ${updates.length} instancias.`);
  return updates;
}

async function updateInstance(instanceId: string, index: GateIndex, ensureJar: (jar: GateJar) => Promise<void>) {
  // Download first, without holding the instance: a slow download never blocks the organizer.
  const [peek] = await db.select().from(privateInstances).where(eq(privateInstances.id, instanceId));
  if (!peek) return null;
  const draftFiles = await db.select().from(instanceFiles).where(eq(instanceFiles.instanceId, instanceId));
  const [latestPeek] = await db
    .select({ manifest: instanceReleases.manifest })
    .from(instanceReleases)
    .where(eq(instanceReleases.instanceId, instanceId))
    .orderBy(desc(instanceReleases.version))
    .limit(1);
  const publishedPeek = latestPeek ? parseManifest(latestPeek.manifest) : null;
  const wanted = [
    publishedPeek && pickGateJar(index, publishedPeek.loader, publishedPeek.minecraft),
    pickGateJar(index, peek.loader, peek.minecraftVersion),
  ];
  const needed =
    (publishedPeek && wanted[0] && swapGate(publishedPeek.files, wanted[0])) || (wanted[1] && swapGate(draftFiles, wanted[1]));
  if (!needed) return null;
  for (const jar of wanted) if (jar) await ensureJar(jar);

  return db.transaction(async (tx) => {
    // Same lock as a manual publish, then everything is read again.
    const [instance] = await tx.select().from(privateInstances).where(eq(privateInstances.id, instanceId)).for('update');
    if (!instance) return null;
    const [latest] = await tx
      .select({ manifest: instanceReleases.manifest })
      .from(instanceReleases)
      .where(eq(instanceReleases.instanceId, instanceId))
      .orderBy(desc(instanceReleases.version))
      .limit(1);

    let published: number | null = null;
    let file = '';
    if (latest) {
      const before = parseManifest(latest.manifest);
      const jar = pickGateJar(index, before.loader, before.minecraft);
      const swap = jar && swapGate(before.files, jar);
      if (jar && swap) {
        published = instance.currentVersion + 1;
        file = jar.file;
        // The last published version with only the jar swapped: its own settings, not the draft's.
        const manifest = buildManifest({
          instance: before.instance,
          name: before.name,
          version: published,
          minecraft: before.minecraft,
          loader: before.loader,
          loader_version: before.loader_version,
          server: before.server,
          locked_dirs: before.locked_dirs,
          restart_required: false,
          grace_minutes: 0,
          published_at: new Date().toISOString(),
          files: swap.files,
        });
        await tx.insert(instanceReleases).values({
          instanceId,
          version: published,
          manifest,
          signature: signText(manifest),
          restartRequired: false,
          graceMinutes: 0,
          notes: notesFor(index.tag, jar),
          publishedBy: null,
        });
        await tx
          .update(privateInstances)
          .set({ currentVersion: published, updatedAt: new Date() })
          .where(eq(privateInstances.id, instanceId));
      }
    }

    const draft = await tx.select().from(instanceFiles).where(eq(instanceFiles.instanceId, instanceId));
    const draftJar = pickGateJar(index, instance.loader, instance.minecraftVersion);
    const draftSwap = draftJar && swapGate(draft, draftJar);
    if (draftJar && draftSwap) {
      file ||= draftJar.file;
      for (const path of draftSwap.replaced) {
        await tx.delete(instanceFiles).where(and(eq(instanceFiles.instanceId, instanceId), eq(instanceFiles.path, path)));
      }
      await tx.insert(instanceFiles).values({ instanceId, ...draftSwap.replacement });
      // Only the draft changed (nothing was published): it now differs from the published version.
      if (published === null) {
        await tx.update(privateInstances).set({ dirty: true, updatedAt: new Date() }).where(eq(privateInstances.id, instanceId));
      }
    }
    if (published === null && !draftSwap) return null;

    const detail = published
      ? `v${published}: Takumi Gate ${index.tag} (${file}). Actualiza también el servidor del evento.`
      : `Borrador: Takumi Gate ${index.tag} (${file}). Se publicará con tu próxima versión.`;
    await tx.insert(instanceAudit).values({ instanceId, userId: null, action: 'gate.update', detail });
    return { instanceId, published, draft: !!draftSwap, file } satisfies GateUpdate;
  });
}
