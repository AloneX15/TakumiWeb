import { PGlite } from '@electric-sql/pglite';
import { createHash } from 'node:crypto';
import { asc, desc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from '../db/schema';

const storageDir = mkdtempSync(join(tmpdir(), 'takumi-gate-'));
const client = new PGlite();
const testDb = drizzle(client, { schema });

vi.mock('$env/dynamic/private', () => ({ env: { STORAGE_DIR: storageDir } }));
vi.mock('../db', () => ({ db: testDb }));
vi.mock('./signing', () => ({ signText: (text: string) => `firma:${text.length}` }));

const { installGate, parseGateIndex, pickGateJar, swapGate, updateGateEverywhere } = await import('./gate-updates');
const { publish, putFile } = await import('./service');
const { parseManifest } = await import('./manifest');
const { gateConnection, recordGateContact } = await import('./gate');

const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const OLD = new TextEncoder().encode('gate 0.1.0');
const NEW_FABRIC = new TextEncoder().encode('gate 0.2.0 fabric 26.3');
const NEW_FORGE = new TextEncoder().encode('gate 0.2.0 forge 1.21.1');
const OTHER_MOD = { sha256: 'a'.repeat(64), size: 10 };

function jar(loader: string, loaders: string[], minecraft: string[], node: string, data: Uint8Array) {
  const file = `takumi_gate-${loader}-0.2.0+mc${node}.jar`;
  return { loaders, minecraft, version: '0.2.0', file, url: `https://github.com/AloneX15/TakumiGate/releases/download/v0.2.0/${file}`, sha256: sha(data), size: data.byteLength };
}

const INDEX = {
  format: 1,
  mod: 'takumi_gate',
  tag: 'v0.2.0',
  jars: [jar('fabric', ['fabric', 'quilt'], ['26.3'], '26.3', NEW_FABRIC), jar('forge', ['forge'], ['1.21.1'], '1.21.1', NEW_FORGE)],
};
const BODIES: Record<string, Uint8Array> = { [INDEX.jars[0].url]: NEW_FABRIC, [INDEX.jars[1].url]: NEW_FORGE };

let downloads = 0;
let serveBroken = false;
const fakeFetch = (async (input: string | URL | Request) => {
  const url = String(input);
  if (url.endsWith('takumi-gate.json')) return new Response(JSON.stringify(INDEX));
  const body = BODIES[url];
  if (!body) return new Response('no', { status: 404 });
  downloads++;
  return new Response(Buffer.from(serveBroken ? new TextEncoder().encode('manipulado') : body));
}) as typeof fetch;

let ownerId = '';

async function instance(minecraftVersion: string, loader: 'fabric' | 'forge', gate: string | null) {
  const [row] = await testDb
    .insert(schema.privateInstances)
    .values({ name: `Evento ${minecraftVersion} ${loader}`, minecraftVersion, loader, ownerId })
    .returning({ id: schema.privateInstances.id });
  await putFile(row.id, ownerId, 'mods/otro-mod.jar', OTHER_MOD);
  if (gate) await putFile(row.id, ownerId, `mods/${gate}`, { sha256: sha(OLD), size: OLD.byteLength });
  return row.id;
}

const releasesOf = (id: string) =>
  testDb.select().from(schema.instanceReleases).where(eq(schema.instanceReleases.instanceId, id)).orderBy(desc(schema.instanceReleases.version));
const draftOf = async (id: string) =>
  (await testDb.select().from(schema.instanceFiles).where(eq(schema.instanceFiles.instanceId, id)).orderBy(asc(schema.instanceFiles.path))).map((f) => `${f.path}@${f.sha256.slice(0, 6)}`);
const instanceRow = async (id: string) => (await testDb.select().from(schema.privateInstances).where(eq(schema.privateInstances.id, id)))[0];

beforeAll(async () => {
  await migrate(testDb, { migrationsFolder: 'drizzle' });
});

beforeEach(async () => {
  downloads = 0;
  serveBroken = false;
  await testDb.delete(schema.privateInstances);
  await testDb.delete(schema.users);
  const [user] = await testDb
    .insert(schema.users)
    .values({ username: 'Organiza', email: 'org@example.com', passwordHash: 'x' })
    .returning({ id: schema.users.id });
  ownerId = user.id;
});

afterAll(async () => {
  await client.close();
  rmSync(storageDir, { recursive: true, force: true });
});

describe('index', () => {
  it('drops entries that are not Takumi Gate jars or point somewhere unsafe', () => {
    const index = parseGateIndex({
      ...INDEX,
      jars: [...INDEX.jars, { ...INDEX.jars[0], file: '../evil.jar' }, { ...INDEX.jars[0], url: 'http://evil.example/x.jar' }],
    })!;
    expect(index.jars).toHaveLength(2);
    expect(parseGateIndex({ ...INDEX, mod: 'takumi_skins' })).toBeNull();
    expect(pickGateJar(index, 'quilt', '26.3')?.file).toBe('takumi_gate-fabric-0.2.0+mc26.3.jar');
    expect(pickGateJar(index, 'neoforge', '26.3')).toBeNull();
  });

  it('swaps every Gate jar for the new one and keeps the policy', () => {
    const files = [
      { path: 'mods/takumi_gate-fabric-0.1.0+mc26.3.jar', sha256: 'b'.repeat(64), size: 1, policy: 'default' as const },
      { path: 'mods/sodium.jar', sha256: 'c'.repeat(64), size: 1, policy: 'enforced' as const },
    ];
    const swap = swapGate(files, INDEX.jars[0])!;
    expect(swap.files.map((f) => f.path).sort()).toEqual(['mods/sodium.jar', 'mods/takumi_gate-fabric-0.2.0+mc26.3.jar']);
    expect(swap.replacement.policy).toBe('default');
    expect(swapGate(swap.files, INDEX.jars[0])).toBeNull();
    expect(swapGate([files[1]], INDEX.jars[0])).toBeNull();
  });
});

describe('event server contact', () => {
  it('records when the Gate server calls and which version it runs', async () => {
    const id = await instance('26.3', 'fabric', null);
    await testDb.update(schema.privateInstances).set({ gateKeyHash: 'f'.repeat(64) }).where(eq(schema.privateInstances.id, id));
    expect(gateConnection(await instanceRow(id))).toEqual({ state: 'never' });

    await recordGateContact(id, 'TakumiGate/0.2.0+mc26.3 Java-HttpClient');
    const seen = gateConnection(await instanceRow(id));
    expect(seen).toMatchObject({ state: 'connected', version: '0.2.0+mc26.3' });

    await recordGateContact(id, 'curl/8.0'); // something else with the key: still a contact, no version
    expect(gateConnection(await instanceRow(id))).toMatchObject({ state: 'connected', version: null });
  });
});

describe('updateGateEverywhere', () => {
  it('publishes the last version with only the Gate jar swapped, without a restart', async () => {
    const id = await instance('26.3', 'fabric', 'takumi_gate-fabric-0.1.0+mc26.3.jar');
    await publish(id, ownerId, { graceMinutes: 5, notes: 'v1', forceRestart: false });

    const updates = await updateGateEverywhere(fakeFetch);
    expect(updates).toEqual([{ instanceId: id, published: 2, draft: true, file: 'takumi_gate-fabric-0.2.0+mc26.3.jar' }]);

    const [latest, previous] = await releasesOf(id);
    const manifest = parseManifest(latest.manifest);
    expect(latest.version).toBe(2);
    expect(latest.restartRequired).toBe(false);
    expect(latest.publishedBy).toBeNull();
    expect(latest.notes).toContain('servidor del evento');
    expect(manifest.files.map((f) => f.path)).toEqual(['mods/otro-mod.jar', 'mods/takumi_gate-fabric-0.2.0+mc26.3.jar']);
    expect(manifest.files[1].sha256).toBe(sha(NEW_FABRIC));
    expect(parseManifest(previous.manifest).files[1].sha256).toBe(sha(OLD));
    expect(await draftOf(id)).toEqual([`mods/otro-mod.jar@aaaaaa`, `mods/takumi_gate-fabric-0.2.0+mc26.3.jar@${sha(NEW_FABRIC).slice(0, 6)}`]);
    expect((await instanceRow(id)).dirty).toBe(false);
    expect((await instanceRow(id)).currentVersion).toBe(2);
    expect(existsSync(join(storageDir, 'objects', sha(NEW_FABRIC).slice(0, 2), sha(NEW_FABRIC)))).toBe(true);

    expect(await updateGateEverywhere(fakeFetch)).toEqual([]); // already up to date
    expect(await releasesOf(id)).toHaveLength(2);
  });

  it('never publishes the organizer’s unpublished changes', async () => {
    const id = await instance('1.21.1', 'forge', 'takumi_gate-forge-0.1.0+mc1.21.1.jar');
    await publish(id, ownerId, { graceMinutes: 5, notes: '', forceRestart: false });
    await putFile(id, ownerId, 'mods/a-medias.jar', { sha256: 'd'.repeat(64), size: 3 });
    await testDb.update(schema.privateInstances).set({ name: 'Nombre sin publicar' }).where(eq(schema.privateInstances.id, id));

    await updateGateEverywhere(fakeFetch);
    const manifest = parseManifest((await releasesOf(id))[0].manifest);
    expect(manifest.files.map((f) => f.path)).not.toContain('mods/a-medias.jar');
    expect(manifest.name).toBe('Evento 1.21.1 forge');
    expect(await draftOf(id)).toContain('mods/a-medias.jar@dddddd');
    expect((await instanceRow(id)).dirty).toBe(true);
  });

  it('updates only the draft of an instance never published', async () => {
    const id = await instance('26.3', 'fabric', 'takumi_gate-fabric-0.1.0+mc26.3.jar');
    const [update] = await updateGateEverywhere(fakeFetch);
    expect(update).toEqual({ instanceId: id, published: null, draft: true, file: 'takumi_gate-fabric-0.2.0+mc26.3.jar' });
    expect(await releasesOf(id)).toHaveLength(0);
    const [log] = await testDb.select().from(schema.instanceAudit).where(eq(schema.instanceAudit.action, 'gate.update'));
    expect(log.detail).toContain('Borrador');
  });

  it('leaves instances without Gate, or without a build for their version, alone', async () => {
    const noGate = await instance('26.3', 'fabric', null);
    const unsupported = await instance('26.2', 'fabric', 'takumi_gate-fabric-0.1.0+mc26.2.jar');
    await publish(noGate, ownerId, { graceMinutes: 0, notes: '', forceRestart: false });
    await publish(unsupported, ownerId, { graceMinutes: 0, notes: '', forceRestart: false });
    expect(await updateGateEverywhere(fakeFetch)).toEqual([]);
    expect(downloads).toBe(0);
    expect(await releasesOf(noGate)).toHaveLength(1);
    expect(await releasesOf(unsupported)).toHaveLength(1);
  });

  it('changes nothing when the download does not match the index', async () => {
    const id = await instance('26.3', 'fabric', 'takumi_gate-fabric-0.1.0+mc26.3.jar');
    await publish(id, ownerId, { graceMinutes: 0, notes: '', forceRestart: false });
    serveBroken = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await updateGateEverywhere(fakeFetch)).toEqual([]);
    expect(await releasesOf(id)).toHaveLength(1);
    expect(await draftOf(id)).toContain(`mods/takumi_gate-fabric-0.1.0+mc26.3.jar@${sha(OLD).slice(0, 6)}`);
  });
});

describe('installGate', () => {
  async function bare(minecraftVersion: string, loader: 'fabric' | 'forge' | 'vanilla') {
    const [row] = await testDb
      .insert(schema.privateInstances)
      .values({ name: `Nueva ${minecraftVersion} ${loader}`, minecraftVersion, loader, ownerId })
      .returning({ id: schema.privateInstances.id });
    return row.id;
  }

  it('adds the latest Gate jar to mods/ of a new instance, as enforced and unpublished', async () => {
    const id = await bare('26.3', 'fabric');
    expect(await installGate(id, 'fabric', '26.3', fakeFetch)).toBe(INDEX.jars[0].file);
    expect(await draftOf(id)).toEqual([`mods/${INDEX.jars[0].file}@${sha(NEW_FABRIC).slice(0, 6)}`]);
    const [file] = await testDb.select().from(schema.instanceFiles).where(eq(schema.instanceFiles.instanceId, id));
    expect(file.policy).toBe('enforced');
    expect((await instanceRow(id)).dirty).toBe(true);
  });

  it('replaces the jar of another version when the settings change, and is idempotent', async () => {
    const id = await instance('1.21.1', 'forge', 'takumi_gate-forge-0.1.0+mc1.21.1.jar');
    expect(await installGate(id, 'forge', '1.21.1', fakeFetch)).toBe(INDEX.jars[1].file);
    expect(await installGate(id, 'forge', '1.21.1', fakeFetch)).toBe(INDEX.jars[1].file);
    const gates = (await draftOf(id)).filter((p) => p.includes('takumi_gate'));
    expect(gates).toEqual([`mods/${INDEX.jars[1].file}@${sha(NEW_FORGE).slice(0, 6)}`]);
  });

  it('does nothing for vanilla, unsupported versions or a failing download, and never throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await installGate(await bare('26.3', 'vanilla'), 'vanilla', '26.3', fakeFetch)).toBeNull();
    const old = await bare('26.2', 'fabric');
    expect(await installGate(old, 'fabric', '26.2', fakeFetch)).toBeNull();
    expect(await draftOf(old)).toEqual([]);
    const broken = await bare('26.3', 'fabric');
    serveBroken = true;
    expect(await installGate(broken, 'fabric', '26.3', fakeFetch)).toBeNull();
    expect(await draftOf(broken)).toEqual([]);
  });
});
