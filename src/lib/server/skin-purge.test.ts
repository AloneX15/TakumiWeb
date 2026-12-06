import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './db/schema';

// Real Postgres (embedded) and a real blob store in a temporary folder.
const storageDir = mkdtempSync(join(tmpdir(), 'takumi-skins-'));
const client = new PGlite();
const testDb = drizzle(client, { schema });

vi.mock('$env/dynamic/private', () => ({ env: { STORAGE_DIR: storageDir } }));
vi.mock('./db', () => ({ db: testDb }));

const { ORPHAN_GRACE_MS, purgeOrphanTextures, uploadTexture, clearTexture } = await import('./skins');
const { putBuffer } = await import('./instances/storage');

function png(red: number, height = 64) {
  const image = new PNG({ width: 64, height });
  image.data.fill(255);
  for (let i = 0; i < image.data.length; i += 4) image.data[i] = red;
  return PNG.sync.write(image);
}

const blob = (sha: string) => join(storageDir, 'objects', sha.slice(0, 2), sha);
const later = () => new Date(Date.now() + ORPHAN_GRACE_MS + 60_000);
let userId = '';

async function upload(red: number, kind: 'skin' | 'cape' = 'skin') {
  const result = await uploadTexture(userId, kind, png(red, kind === 'skin' ? 64 : 32));
  if (!result.ok) throw new Error(result.error);
  return kind === 'skin' ? result.info.skin! : result.info.cape!;
}

beforeAll(async () => {
  await migrate(testDb, { migrationsFolder: 'drizzle' });
});

beforeEach(async () => {
  await testDb.delete(schema.releases);
  await testDb.delete(schema.skinTextures);
  await testDb.delete(schema.users);
  const [user] = await testDb
    .insert(schema.users)
    .values({ username: 'Steve', email: 'steve@example.com', passwordHash: 'x' })
    .returning({ id: schema.users.id });
  userId = user.id;
});

afterAll(async () => {
  await client.close();
  rmSync(storageDir, { recursive: true, force: true });
});

describe('purgeOrphanTextures', () => {
  it('keeps the skin and cape someone wears', async () => {
    const skin = await upload(10);
    const cape = await upload(20, 'cape');
    expect(await purgeOrphanTextures(later())).toBe(0);
    expect(existsSync(blob(skin))).toBe(true);
    expect(existsSync(blob(cape))).toBe(true);
  });

  it('deletes a replaced skin once the grace period is over', async () => {
    const old = await upload(30);
    const current = await upload(40);
    expect(await purgeOrphanTextures(new Date())).toBe(0); // just replaced: still in the grace period
    expect(existsSync(blob(old))).toBe(true);

    expect(await purgeOrphanTextures(later())).toBe(1);
    expect(existsSync(blob(old))).toBe(false);
    expect(existsSync(blob(current))).toBe(true);
    expect(await testDb.select().from(schema.skinTextures).where(eq(schema.skinTextures.sha256, old))).toEqual([]);
  });

  it('deletes removed capes and the textures of deleted accounts', async () => {
    const cape = await upload(50, 'cape');
    await clearTexture(userId, 'cape');
    const skin = await upload(60);
    await testDb.delete(schema.users).where(eq(schema.users.id, userId));
    expect(await purgeOrphanTextures(later())).toBe(2);
    expect(existsSync(blob(cape))).toBe(false);
    expect(existsSync(blob(skin))).toBe(false);
  });

  it('never deletes a blob something else in the store uses', async () => {
    const sha = await upload(70);
    await upload(80);
    await testDb.insert(schema.releases).values({ version: '1.0.0', downloadUrl: 'https://example.com/a', sha256: sha });
    expect(await purgeOrphanTextures(later())).toBe(0);
    expect(existsSync(blob(sha))).toBe(true);
  });

  it('leaves blobs that were never stored as skins alone', async () => {
    const { sha256 } = await putBuffer(new TextEncoder().encode('instance file'));
    expect(await purgeOrphanTextures(later())).toBe(0);
    expect(existsSync(blob(sha256))).toBe(true);
  });

  it('uploading an orphan again makes it worn and recent', async () => {
    const first = await upload(90);
    await upload(100);
    expect(await upload(90)).toBe(first);
    expect(await purgeOrphanTextures(later())).toBe(1); // only the 100 one
    expect(existsSync(blob(first))).toBe(true);
  });
});
