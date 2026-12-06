import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * TOTP secrets are stored encrypted (AES-256-GCM), so a copy of the database alone is not enough to generate
 * codes. Each secret is bound to its user id (additional authenticated data): it cannot be moved to another account.
 *
 * Production: TOTP_ENCRYPTION_KEY = 32 random bytes in base64 (`openssl rand -base64 32`).
 * Development: a key is generated once and kept in ./data/totp-key.
 * Losing the key only disables two-factor authentication for everyone (an admin or SQL resets it); nothing else.
 */

const DEV_KEY_FILE = './data/totp-key';
const VERSION = 'v1';

let cached: Buffer | undefined;

export class TotpKeyMissing extends Error {
  constructor() {
    super('[takumi] Falta TOTP_ENCRYPTION_KEY (32 bytes en base64; genera una con: openssl rand -base64 32).');
  }
}

export function encryptionKey(): Buffer {
  if (cached) return cached;
  const configured = env.TOTP_ENCRYPTION_KEY?.trim();
  let key: Buffer;
  if (configured) {
    key = Buffer.from(configured, 'base64');
  } else if (dev || env.NODE_ENV === 'test') {
    if (!existsSync(DEV_KEY_FILE)) {
      mkdirSync(dirname(DEV_KEY_FILE), { recursive: true });
      writeFileSync(DEV_KEY_FILE, randomBytes(32).toString('base64'));
    }
    key = Buffer.from(readFileSync(DEV_KEY_FILE, 'utf8').trim(), 'base64');
  } else {
    throw new TotpKeyMissing();
  }
  if (key.length !== 32) {
    throw new Error('[takumi] TOTP_ENCRYPTION_KEY debe ser de 32 bytes en base64 (openssl rand -base64 32).');
  }
  return (cached = key);
}

/** "v1.<iv>.<ciphertext>.<tag>" (base64url). */
export function seal(plaintext: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [VERSION, iv, body, cipher.getAuthTag()].map((part) => (typeof part === 'string' ? part : part.toString('base64url'))).join('.');
}

/** Throws when the value was altered, belongs to another user or was sealed with another key. */
export function open(sealed: string, userId: string): string {
  const [version, iv, body, tag] = sealed.split('.');
  if (version !== VERSION || !iv || !body || !tag) throw new Error('invalid sealed value');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
}
