import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as schema from '../db/schema';

const storageDir = mkdtempSync(join(tmpdir(), 'takumi-cover-'));
const client = new PGlite();
const testDb = drizzle(client, { schema });

vi.mock('$env/dynamic/private', () => ({ env: { STORAGE_DIR: storageDir } }));
vi.mock('../db', () => ({ db: testDb }));

const { cleanImage, clearInstanceImage, setInstanceImage } = await import('./image');

function png(width: number, height: number, red = 200) {
  const image = new PNG({ width, height });
  image.data.fill(255);
  for (let i = 0; i < image.data.length; i += 4) image.data[i] = red;
  return PNG.sync.write(image);
}

/** A PNG with a tEXt chunk (and trailing bytes) inserted before IEND. */
function pngWithText(text: string) {
  const base = png(64, 64);
  const body = Buffer.from(`Comment\0${text}`, 'latin1');
  const type = Buffer.from('tEXt');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([type, body])) >>> 0);
  const iend = base.length - 12;
  return Buffer.concat([base.subarray(0, iend), length, type, body, crc, base.subarray(iend), Buffer.from('trailing')]);
}

function segment(marker: number, payload: Buffer) {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(payload.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, payload]);
}

/** A structurally valid JPEG (segments only; the scan data is not real) with EXIF, XMP and a comment. */
function jpeg(width: number, height: number) {
  const sof = Buffer.alloc(15);
  sof[0] = 8;
  sof.writeUInt16BE(height, 1);
  sof.writeUInt16BE(width, 3);
  sof[5] = 3;
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    segment(0xe1, Buffer.from('Exif\0\0GPS 40.4168,-3.7038 Canon', 'latin1')),
    segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>autor</x:xmpmeta>', 'latin1')),
    segment(0xfe, Buffer.from('comentario privado', 'latin1')),
    segment(0xee, Buffer.from('Adobe\0\x64\0\0\0\0\x01', 'latin1')),
    segment(0xdb, Buffer.alloc(65, 1)),
    segment(0xc0, sof),
    segment(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]),
    Buffer.from([0xff, 0xd9]),
    Buffer.from('basura al final'),
  ]);
}

beforeAll(async () => {
  await migrate(testDb, { migrationsFolder: 'drizzle' });
});

afterAll(async () => {
  await client.close();
  rmSync(storageDir, { recursive: true, force: true });
});

describe('cleanImage', () => {
  it('re-encodes PNGs without their text chunks or trailing data', () => {
    const result = cleanImage(pngWithText('ubicación secreta'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.type).toBe('image/png');
    expect(result.data.includes(Buffer.from('ubicación'))).toBe(false);
    expect(result.data.includes(Buffer.from('trailing'))).toBe(false);
    expect(PNG.sync.read(result.data).width).toBe(64);
  });

  it('removes EXIF, XMP and comments from JPEGs and keeps the image segments', () => {
    const result = cleanImage(jpeg(1280, 720));
    expect(result).toMatchObject({ ok: true, type: 'image/jpeg', width: 1280, height: 720 });
    if (!result.ok) return;
    for (const secret of ['GPS', 'Canon', 'xmpmeta', 'comentario', 'basura']) {
      expect(result.data.includes(Buffer.from(secret)), secret).toBe(false);
    }
    expect(result.data.includes(Buffer.from('JFIF'))).toBe(true);
    expect(result.data.includes(Buffer.from('Adobe'))).toBe(true);
    expect(result.data.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
  });

  it('rejects other formats, damaged files and wrong sizes', () => {
    expect(cleanImage(Buffer.from('GIF89a……'))).toEqual({ ok: false, error: expect.stringContaining('PNG o JPG') });
    expect(cleanImage(Buffer.from('<svg onload=alert(1)>'))).toMatchObject({ ok: false });
    expect(cleanImage(jpeg(1280, 720).subarray(0, 40))).toMatchObject({ ok: false });
    expect(cleanImage(png(32, 32))).toEqual({ ok: false, error: expect.stringContaining('entre 64 y 2048') });
    expect(cleanImage(jpeg(4096, 2160))).toEqual({ ok: false, error: expect.stringContaining('entre 64 y 2048') });
    expect(cleanImage(new Uint8Array(3 * 1024 * 1024))).toEqual({ ok: false, error: expect.stringContaining('2 MB') });
  });
});

describe('instance cover', () => {
  it('stores the cleaned image and frees the previous one', async () => {
    const [user] = await testDb
      .insert(schema.users)
      .values({ username: 'Organiza', email: 'org@example.com', passwordHash: 'x' })
      .returning({ id: schema.users.id });
    const [instance] = await testDb
      .insert(schema.privateInstances)
      .values({ name: 'Evento', minecraftVersion: '1.21.1', ownerId: user.id })
      .returning({ id: schema.privateInstances.id });
    const blob = (sha: string) => join(storageDir, 'objects', sha.slice(0, 2), sha);
    const row = async () => (await testDb.select().from(schema.privateInstances).where(eq(schema.privateInstances.id, instance.id)))[0];

    const first = await setInstanceImage(instance.id, user.id, png(320, 180, 10));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(await row()).toMatchObject({ imageSha: first.sha256, imageType: 'image/png' });
    expect(existsSync(blob(first.sha256))).toBe(true);

    const second = await setInstanceImage(instance.id, user.id, jpeg(1280, 720));
    if (!second.ok) throw new Error(second.error);
    expect(await row()).toMatchObject({ imageSha: second.sha256, imageType: 'image/jpeg' });
    expect(existsSync(blob(first.sha256))).toBe(false);

    expect(await setInstanceImage(instance.id, user.id, Buffer.from('no'))).toMatchObject({ ok: false });
    expect((await row()).imageSha).toBe(second.sha256);

    await clearInstanceImage(instance.id, user.id);
    expect(await row()).toMatchObject({ imageSha: null, imageType: null });
    expect(existsSync(blob(second.sha256))).toBe(false);
  });
});
