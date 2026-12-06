import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * TOTP (RFC 6238) with the settings every authenticator app supports: SHA-1, 6 digits, 30-second steps.
 * Google/Microsoft Authenticator, Aegis, 1Password, Bitwarden… read the otpauth:// URI from the QR code.
 */

export const DIGITS = 6;
export const STEP_SECONDS = 30;
/** Accepted clock drift, in steps on each side (±30 s). */
const WINDOW = 1;
/** Shown in the authenticator app. No domain: the site's address only lives in ORIGIN. */
export const ISSUER = 'Takumi';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function encodeBase32(data: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function decodeBase32(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) throw new Error('invalid base32');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new random secret (160 bits, as RFC 4226 recommends), base32-encoded. */
export function generateSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function hotp(key: Uint8Array, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac('sha1', key).update(message).digest();
  const offset = mac[mac.length - 1] & 0xf;
  const number = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return number.toString().padStart(DIGITS, '0');
}

export function stepAt(timeMs: number) {
  return Math.floor(timeMs / 1000 / STEP_SECONDS);
}

/** True when the input looks like an authenticator code (6 digits, spaces allowed). */
export function isTotpCode(input: string) {
  return new RegExp(`^\\d{${DIGITS}}$`).test(input.replace(/\s/g, ''));
}

/** The step the code belongs to, or null when it matches none within the allowed drift. */
export function verifyTotp(secret: string, input: string, timeMs: number): number | null {
  const code = input.replace(/\s/g, '');
  if (!isTotpCode(code)) return null;
  const key = decodeBase32(secret);
  const now = stepAt(timeMs);
  let matched: number | null = null;
  // Check every step in the window (no early return), so the time taken does not depend on which one matches.
  for (let step = now - WINDOW; step <= now + WINDOW; step++) {
    if (timingSafeEqual(Buffer.from(hotp(key, step)), Buffer.from(code))) matched = step;
  }
  return matched;
}

/** URI the QR code carries (Key Uri Format understood by all authenticator apps). */
export function otpauthUri(account: string, secret: string) {
  const label = `${encodeURIComponent(ISSUER)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret,
    issuer: ISSUER,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params}`;
}

// Recovery codes ------------------------------------------------------------------------------------------------------

const RECOVERY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no 0/o, 1/l/i
const RECOVERY_LENGTH = 10;

/** A single-use recovery code, e.g. "k7m2p-xq9rt" (about 49 bits of entropy). */
export function generateRecoveryCode(): string {
  let code = '';
  for (let i = 0; i < RECOVERY_LENGTH; i++) code += RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)];
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

export function normalizeRecoveryCode(input: string) {
  return input.toLowerCase().replace(/[\s-]/g, '');
}

/** Recovery codes are long random values, so a plain SHA-256 is enough to store them (as with session tokens). */
export function hashRecoveryCode(input: string) {
  return createHash('sha256').update(normalizeRecoveryCode(input)).digest('hex');
}
