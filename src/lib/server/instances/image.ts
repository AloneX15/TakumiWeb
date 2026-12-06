import { eq, sql } from 'drizzle-orm';
import { PNG } from 'pngjs';
import { db } from '../db';
import { instanceFiles, instanceReleases, privateInstances, releases, skinTextures } from '../db/schema';
import { audit } from './service';
import { putBuffer, remove } from './storage';

/**
 * Cover image of a private instance: uploaded on the website, shown there and in Takumi Launcher.
 *
 * Only PNG and JPEG. Every image is cleaned before it is stored: PNGs are decoded and written again (no text chunks,
 * no trailing data), JPEGs lose their metadata segments (EXIF with GPS position and camera, XMP, comments…). Served
 * with its own content type, `nosniff` and a CSP that allows nothing, so it can never run as a page.
 */

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MIN_SIDE = 64;
const MAX_SIDE = 2048;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type ImageType = 'image/png' | 'image/jpeg';
export type CleanImage = { ok: true; data: Buffer; type: ImageType; width: number; height: number } | { ok: false; error: string };

const SIZE_ERROR = `La imagen tiene que medir entre ${MIN_SIDE} y ${MAX_SIDE} píxeles por lado (recomendado 1280×720).`;

export function cleanImage(input: Uint8Array): CleanImage {
  const bytes = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (bytes.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: 'La imagen pesa demasiado (máximo 2 MB).' };
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return cleanPng(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return cleanJpeg(bytes);
  return { ok: false, error: 'La imagen tiene que ser PNG o JPG.' };
}

function sideOk(width: number, height: number) {
  return width >= MIN_SIDE && height >= MIN_SIDE && width <= MAX_SIDE && height <= MAX_SIDE;
}

function cleanPng(bytes: Buffer): CleanImage {
  if (bytes.byteLength < 24 || bytes.toString('latin1', 12, 16) !== 'IHDR') return { ok: false, error: 'El PNG está dañado.' };
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  // From the header first, so a huge declared size never gets decoded.
  if (!sideOk(width, height)) return { ok: false, error: SIZE_ERROR };
  const end = pngEnd(bytes);
  if (end === null) return { ok: false, error: 'El PNG está dañado.' };
  let image: PNG;
  try {
    // Without what some editors append after IEND: the decoder refuses it and it is dropped anyway.
    image = PNG.sync.read(bytes.subarray(0, end));
  } catch {
    return { ok: false, error: 'El PNG está dañado.' };
  }
  const data = PNG.sync.write(image, { colorType: 6, inputColorType: 6, bitDepth: 8 });
  if (data.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: 'La imagen pesa demasiado una vez limpia (máximo 2 MB). Prueba con JPG.' };
  return { ok: true, data, type: 'image/png', width, height };
}

/** Offset just past the IEND chunk, or null when the chunks do not add up. */
function pngEnd(bytes: Buffer) {
  let i = 8;
  while (i + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(i);
    const type = bytes.toString('latin1', i + 4, i + 8);
    const next = i + 12 + length;
    if (next > bytes.length) return null;
    if (type === 'IEND') return next;
    i = next;
  }
  return null;
}

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/** Copies the JPEG segment by segment without APP1–APP13, APP15 (EXIF, XMP, ICC is APP2…) and comments. */
export function cleanJpeg(bytes: Buffer): CleanImage {
  const damaged: CleanImage = { ok: false, error: 'El JPG está dañado.' };
  const out: Buffer[] = [bytes.subarray(0, 2)];
  let i = 2;
  let size: { width: number; height: number } | null = null;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) return damaged;
    while (bytes[i + 1] === 0xff) i++; // fill bytes
    const marker = bytes[i + 1];
    if (marker === undefined) return damaged;
    if (marker === 0xda) {
      // Start of scan: compressed data up to the end-of-image marker; anything after it is dropped.
      const end = bytes.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (end <= i) return damaged;
      out.push(bytes.subarray(i, end + 2));
      break;
    }
    if (marker === 0xd9) return damaged; // end before any image data
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(bytes.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > bytes.length) return damaged;
    const length = bytes.readUInt16BE(i + 2);
    if (length < 2 || i + 2 + length > bytes.length) return damaged;
    if (SOF.has(marker)) {
      if (length < 7) return damaged;
      size = { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    }
    // Keep APP0 (JFIF) and APP14 (Adobe colour transform, needed to show some JPEGs right); drop the rest of the
    // application segments and comments.
    const metadata = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe;
    if (!metadata) out.push(bytes.subarray(i, i + 2 + length));
    i += 2 + length;
  }
  if (!size) return damaged;
  if (!sideOk(size.width, size.height)) return { ok: false, error: SIZE_ERROR };
  return { ok: true, data: Buffer.concat(out), type: 'image/jpeg', ...size };
}

export function isImageType(value: string | null): value is ImageType {
  return value === 'image/png' || value === 'image/jpeg';
}

/** Stores a cleaned image as the instance's cover, freeing the previous one. */
export async function setInstanceImage(instanceId: string, userId: string, input: Uint8Array) {
  const image = cleanImage(input);
  if (!image.ok) return image;
  const { sha256 } = await putBuffer(image.data);
  const [before] = await db
    .select({ sha: privateInstances.imageSha })
    .from(privateInstances)
    .where(eq(privateInstances.id, instanceId));
  await db.update(privateInstances).set({ imageSha: sha256, imageType: image.type, updatedAt: new Date() }).where(eq(privateInstances.id, instanceId));
  if (before?.sha && before.sha !== sha256) await freeBlob(before.sha);
  await audit(instanceId, userId, 'image', `${image.width}×${image.height}`);
  return { ok: true as const, sha256 };
}

export async function clearInstanceImage(instanceId: string, userId: string) {
  const [before] = await db
    .select({ sha: privateInstances.imageSha })
    .from(privateInstances)
    .where(eq(privateInstances.id, instanceId));
  if (!before?.sha) return;
  await db.update(privateInstances).set({ imageSha: null, imageType: null, updatedAt: new Date() }).where(eq(privateInstances.id, instanceId));
  await freeBlob(before.sha);
  await audit(instanceId, userId, 'image.remove');
}

/** Deletes a replaced image unless something else in the shared store uses the same bytes. */
async function freeBlob(sha: string) {
  const checks = await Promise.all([
    db.select({ x: sql`1` }).from(privateInstances).where(eq(privateInstances.imageSha, sha)).limit(1),
    db.select({ x: sql`1` }).from(instanceFiles).where(eq(instanceFiles.sha256, sha)).limit(1),
    db.select({ x: sql`1` }).from(releases).where(eq(releases.sha256, sha)).limit(1),
    db.select({ x: sql`1` }).from(skinTextures).where(eq(skinTextures.sha256, sha)).limit(1),
    db
      .select({ x: sql`1` })
      .from(instanceReleases)
      .where(sql`strpos(${instanceReleases.manifest}, ${sha}) > 0`)
      .limit(1),
  ]);
  if (checks.every((rows) => rows.length === 0)) await remove(sha);
}

/** Response for the stored image of an instance; the URL carries its hash, so it can be cached for a year. */
export async function imageResponse(instance: { imageSha: string | null; imageType: string | null }, openRead: (sha: string) => Promise<ReadableStream<Uint8Array> | null>) {
  if (!instance.imageSha || !isImageType(instance.imageType)) return null;
  const body = await openRead(instance.imageSha);
  if (!body) return null;
  return new Response(body, {
    headers: {
      'content-type': instance.imageType,
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      etag: `"${instance.imageSha}"`,
    },
  });
}
