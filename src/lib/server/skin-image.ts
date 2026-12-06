import { createHash } from 'node:crypto';
import { PNG } from 'pngjs';

/**
 * Validation and normalisation of uploaded skins and capes. Every accepted image is decoded and written back
 * as a plain 8-bit RGBA PNG, so no text chunks, ICC profiles or trailing data from the upload survive, and the
 * Takumi Skins mod can load it with no further processing.
 */

export const MAX_TEXTURE_BYTES = 256 * 1024;
const MAX_PIXELS = 512 * 256;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type TextureKind = 'skin' | 'cape';
export type TextureResult = { ok: true; png: Buffer } | { ok: false; error: string };

export function isTextureKind(value: string): value is TextureKind {
  return value === 'skin' || value === 'cape';
}

/** Checks and re-encodes an uploaded skin (64×64, or legacy 64×32 converted to 64×64) or cape (64×32 up to 512×256). */
export function processTexture(kind: TextureKind, data: Uint8Array): TextureResult {
  const fail = (error: string): TextureResult => ({ ok: false, error });
  if (data.byteLength > MAX_TEXTURE_BYTES) return fail('La imagen pesa demasiado (máximo 256 KB).');
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (bytes.byteLength < PNG_SIGNATURE.length || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return fail('La imagen tiene que ser un PNG.');
  }
  const size = pngSize(bytes);
  if (!size) return fail('El PNG está dañado.');
  // Checked from the header before decoding, so a huge declared size never allocates memory.
  if (size.width * size.height > MAX_PIXELS) return fail(sizeError(kind));
  if (kind === 'skin' ? !isSkinSize(size.width, size.height) : !isCapeSize(size.width, size.height)) {
    return fail(sizeError(kind));
  }

  let image: PNG;
  try {
    image = PNG.sync.read(bytes);
  } catch {
    return fail('El PNG está dañado.');
  }
  if (image.width !== size.width || image.height !== size.height) return fail('El PNG está dañado.');

  const out = kind === 'skin' ? normaliseSkin(image) : copyImage(image);
  return { ok: true, png: PNG.sync.write(out, { colorType: 6, inputColorType: 6, bitDepth: 8 }) };
}

export function textureSha(png: Uint8Array) {
  return createHash('sha256').update(png).digest('hex');
}

function sizeError(kind: TextureKind) {
  return kind === 'skin'
    ? 'Una skin tiene que medir 64×64 píxeles (o 64×32, formato antiguo).'
    : 'Una capa tiene que medir 64×32 píxeles o un múltiplo (128×64, 256×128 o 512×256).';
}

function isSkinSize(width: number, height: number) {
  return width === 64 && (height === 64 || height === 32);
}

function isCapeSize(width: number, height: number) {
  return [64, 128, 256, 512].includes(width) && height * 2 === width;
}

/** Width and height from the IHDR chunk, or null when the header is not a valid PNG. */
export function pngSize(bytes: Buffer) {
  if (bytes.byteLength < 24 || bytes.toString('latin1', 12, 16) !== 'IHDR') return null;
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function copyImage(source: PNG) {
  const out = new PNG({ width: source.width, height: source.height });
  source.data.copy(out.data);
  return out;
}

/**
 * The same clean-up Minecraft applies to downloaded skins (SkinTextureDownloader#processLegacySkin): legacy 64×32
 * skins get their arms and legs mirrored into the 64×64 layout, and the base layer is made opaque so nothing behind
 * the player shows through. Doing it here keeps every client's result identical.
 */
function normaliseSkin(source: PNG) {
  const legacy = source.height === 32;
  const out = new PNG({ width: 64, height: 64 });
  out.data.fill(0);
  source.data.copy(out.data, 0, 0, Math.min(source.data.length, 64 * source.height * 4));
  if (legacy) {
    const copies: [number, number, number, number, number, number][] = [
      [4, 16, 16, 32, 4, 4],
      [8, 16, 16, 32, 4, 4],
      [0, 20, 24, 32, 4, 12],
      [4, 20, 16, 32, 4, 12],
      [8, 20, 8, 32, 4, 12],
      [12, 20, 16, 32, 4, 12],
      [44, 16, -8, 32, 4, 4],
      [48, 16, -8, 32, 4, 4],
      [40, 20, 0, 32, 4, 12],
      [44, 20, -8, 32, 4, 12],
      [48, 20, -16, 32, 4, 12],
      [52, 20, -8, 32, 4, 12],
    ];
    for (const [x, y, dx, dy, w, h] of copies) copyRectMirrored(out, x, y, dx, dy, w, h);
  }
  setNoAlpha(out, 0, 0, 32, 16);
  if (legacy) notchTransparencyHack(out, 32, 0, 64, 32);
  setNoAlpha(out, 0, 16, 64, 32);
  setNoAlpha(out, 16, 48, 48, 64);
  return out;
}

function offset(x: number, y: number) {
  return (y * 64 + x) * 4;
}

/** NativeImage#copyRect(x, y, dx, dy, w, h, mirrorX = true, mirrorY = false). */
function copyRectMirrored(img: PNG, x: number, y: number, dx: number, dy: number, w: number, h: number) {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const from = offset(x + i, y + j);
      const to = offset(x + dx + (w - 1 - i), y + dy + j);
      img.data.copyWithin(to, from, from + 4);
    }
  }
}

function setNoAlpha(img: PNG, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data[offset(x, y) + 3] = 255;
}

/** Old skins often filled the hat layer with an opaque colour; vanilla hides it in that case. */
function notchTransparencyHack(img: PNG, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (img.data[offset(x, y) + 3] < 128) return;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data[offset(x, y) + 3] = 0;
}
