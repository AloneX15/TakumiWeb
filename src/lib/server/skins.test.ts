import { crc32 } from 'node:zlib';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { MAX_LOOKUP, lookupKey, offlineUuid, parseLookup } from './skin-identity';
import { MAX_TEXTURE_BYTES, processTexture } from './skin-image';

function png(width: number, height: number, fill: (x: number, y: number) => [number, number, number, number]) {
  const image = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      [image.data[i], image.data[i + 1], image.data[i + 2], image.data[i + 3]] = fill(x, y);
    }
  }
  return PNG.sync.write(image);
}

const solid = (w: number, h: number, alpha = 255) => png(w, h, () => [200, 40, 40, alpha]);

function decode(buffer: Buffer) {
  return PNG.sync.read(buffer);
}

function alphaAt(image: PNG, x: number, y: number) {
  return image.data[(y * image.width + x) * 4 + 3];
}

describe('processTexture', () => {
  it('accepts a 64×64 skin and returns a plain RGBA PNG', () => {
    const result = processTexture('skin', solid(64, 64));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const image = decode(result.png);
    expect([image.width, image.height]).toEqual([64, 64]);
  });

  it('converts a legacy 64×32 skin to 64×64 with mirrored limbs', () => {
    // Right leg front (4..8, 20..32) is green; it must appear mirrored as the left leg (20..24, 52..64).
    const legacy = png(64, 32, (x, y) => (x >= 4 && x < 8 && y >= 20 ? [0, 255, 0, 255] : [10, 10, 10, 255]));
    const result = processTexture('skin', legacy);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const image = decode(result.png);
    expect([image.width, image.height]).toEqual([64, 64]);
    const i = (55 * 64 + 21) * 4;
    expect([image.data[i], image.data[i + 1], image.data[i + 2]]).toEqual([0, 255, 0]);
  });

  it('makes the base layer opaque but keeps the hat layer transparent', () => {
    const result = processTexture('skin', solid(64, 64, 0));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const image = decode(result.png);
    expect(alphaAt(image, 8, 8)).toBe(255); // face
    expect(alphaAt(image, 40, 8)).toBe(0); // hat
  });

  it('hides a fully opaque hat layer on legacy skins', () => {
    const result = processTexture('skin', solid(64, 32, 255));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(alphaAt(decode(result.png), 40, 8)).toBe(0);
  });

  it('accepts standard and HD capes', () => {
    for (const [w, h] of [
      [64, 32],
      [128, 64],
      [512, 256],
    ]) {
      expect(processTexture('cape', solid(w, h)).ok).toBe(true);
    }
  });

  it('rejects wrong sizes, non-PNG data, corrupt PNGs and oversized files', () => {
    expect(processTexture('skin', solid(128, 128)).ok).toBe(false);
    expect(processTexture('cape', solid(64, 64)).ok).toBe(false);
    expect(processTexture('cape', solid(1024, 512)).ok).toBe(false);
    expect(processTexture('skin', Buffer.from('GIF89a not a png')).ok).toBe(false);
    const broken = Buffer.from(solid(64, 64));
    broken.fill(0, 40);
    expect(processTexture('skin', broken).ok).toBe(false);
    expect(processTexture('skin', Buffer.alloc(MAX_TEXTURE_BYTES + 1)).ok).toBe(false);
  });

  it('drops extra chunks such as text metadata', () => {
    const original = solid(64, 64);
    // Insert a tEXt chunk right after IHDR (8-byte signature + 25-byte IHDR chunk).
    const text = Buffer.from('Comment\0hola');
    const chunk = Buffer.alloc(12 + text.length);
    chunk.writeUInt32BE(text.length, 0);
    chunk.write('tEXt', 4, 'latin1');
    text.copy(chunk, 8);
    chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + text.length)), 8 + text.length);
    const withText = Buffer.concat([original.subarray(0, 33), chunk, original.subarray(33)]);
    expect(withText.includes(Buffer.from('tEXt'))).toBe(true);
    const result = processTexture('skin', withText);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.png.includes(Buffer.from('tEXt'))).toBe(false);
  });
});

describe('skin identity', () => {
  it('computes vanilla offline ids', () => {
    // UUID.nameUUIDFromBytes("OfflinePlayer:Notch") in Java (same as the launcher test).
    expect(offlineUuid('Notch')).toBe('b50ad385829d3141a2167e7d7539ba7f');
  });

  it('maps offline ids by name only when the id matches that exact name', () => {
    const id = offlineUuid('Notch');
    expect(lookupKey(id, 'Notch')).toEqual({ kind: 'offline', uuid: id, name: 'Notch' });
    expect(lookupKey(id, 'Steve')).toBeNull();
    expect(lookupKey(id, undefined)).toBeNull();
  });

  it('maps premium ids by id and ignores other versions', () => {
    const premium = '069a79f444e94726a5befca90e38aaf5';
    expect(lookupKey('069a79f4-44e9-4726-a5be-fca90e38aaf5', 'whatever')).toEqual({ kind: 'premium', uuid: premium });
    expect(lookupKey('069a79f444e91726a5befca90e38aaf5', 'x')).toBeNull();
    expect(lookupKey('not-a-uuid', 'x')).toBeNull();
  });

  it('parses lookups, removing duplicates and enforcing the batch limit', () => {
    const id = offlineUuid('Notch');
    const parsed = parseLookup({ players: [{ uuid: id, name: 'Notch' }, { uuid: id, name: 'Notch' }, { uuid: 'x' }, 5] });
    expect(parsed.ok && parsed.players).toEqual([{ uuid: id, key: { kind: 'offline', uuid: id, name: 'Notch' } }]);
    expect(parseLookup({}).ok).toBe(false);
    const many = Array.from({ length: MAX_LOOKUP + 1 }, () => ({ uuid: id, name: 'Notch' }));
    expect(parseLookup({ players: many }).ok).toBe(false);
  });
});

describe('game tokens', () => {
  it('accept only the sktk_ format the launcher receives', async () => {
    const { isGameTokenFormat } = await import('./game-tokens-format');
    expect(isGameTokenFormat('sktk_' + 'A'.repeat(43))).toBe(true);
    expect(isGameTokenFormat('sktk_' + 'A'.repeat(42))).toBe(false);
    expect(isGameTokenFormat('tkt_' + 'A'.repeat(43))).toBe(false);
    expect(isGameTokenFormat('sktk_' + 'A'.repeat(42) + '=')).toBe(false);
  });

  it('never outlive the launcher session', async () => {
    const { GAME_TOKEN_LIFETIME_MS, gameTokenExpiry } = await import('./game-tokens-format');
    const now = Date.parse('2026-11-22T00:00:00Z');
    const longSession = new Date(now + 90 * 24 * 3600 * 1000);
    const shortSession = new Date(now + 3600 * 1000);
    expect(gameTokenExpiry(now, longSession).getTime()).toBe(now + GAME_TOKEN_LIFETIME_MS);
    expect(gameTokenExpiry(now, shortSession)).toEqual(shortSession);
  });
});
