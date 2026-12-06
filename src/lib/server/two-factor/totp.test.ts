import { describe, expect, it } from 'vitest';
import {
  decodeBase32,
  encodeBase32,
  generateRecoveryCode,
  generateSecret,
  hashRecoveryCode,
  hotp,
  isTotpCode,
  otpauthUri,
  verifyTotp,
} from './totp';

// RFC 6238, appendix B: SHA-1 seed "12345678901234567890" (last 6 of the 8-digit values).
const RFC_SECRET = encodeBase32(Buffer.from('12345678901234567890'));
const RFC_VECTORS: [number, string][] = [
  [59, '287082'],
  [1111111109, '081804'],
  [1111111111, '050471'],
  [1234567890, '005924'],
  [2000000000, '279037'],
];

describe('base32', () => {
  it('round-trips and matches RFC 4648', () => {
    expect(encodeBase32(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(decodeBase32('MZXW6YTBOI').toString()).toBe('foobar');
    expect(decodeBase32('mzxw 6ytb-oi======').toString()).toBe('foobar');
    const secret = generateSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(encodeBase32(decodeBase32(secret))).toBe(secret);
  });

  it('rejects other characters', () => {
    expect(() => decodeBase32('ABC1')).toThrow();
  });
});

describe('TOTP', () => {
  it('matches the RFC 6238 test vectors', () => {
    for (const [seconds, code] of RFC_VECTORS) {
      expect(hotp(decodeBase32(RFC_SECRET), Math.floor(seconds / 30))).toBe(code);
      expect(verifyTotp(RFC_SECRET, code, seconds * 1000)).toBe(Math.floor(seconds / 30));
    }
  });

  it('accepts one step of clock drift on each side and nothing more', () => {
    const now = 1_234_567_890_000;
    const step = Math.floor(now / 30_000);
    const key = decodeBase32(RFC_SECRET);
    expect(verifyTotp(RFC_SECRET, hotp(key, step - 1), now)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, hotp(key, step + 1), now)).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, hotp(key, step - 2), now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, hotp(key, step + 2), now)).toBeNull();
  });

  it('ignores spaces and rejects anything that is not 6 digits', () => {
    expect(verifyTotp(RFC_SECRET, '287 082', 59_000)).not.toBeNull();
    expect(verifyTotp(RFC_SECRET, '28708', 59_000)).toBeNull();
    expect(verifyTotp(RFC_SECRET, 'abcdef', 59_000)).toBeNull();
    expect(isTotpCode('123 456')).toBe(true);
    expect(isTotpCode('k7m2p-xq9rt')).toBe(false);
  });

  it('builds a URI that authenticator apps understand, without the site domain', () => {
    const uri = otpauthUri('Steve Á', 'ABCDEF');
    expect(uri).toBe('otpauth://totp/Takumi:Steve%20%C3%81?secret=ABCDEF&issuer=Takumi&algorithm=SHA1&digits=6&period=30');
  });
});

describe('recovery codes', () => {
  it('are random, readable and hashed the same however they are typed', () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
    expect(generateRecoveryCode()).not.toBe(code);
    expect(hashRecoveryCode(code.toUpperCase().replace('-', ' '))).toBe(hashRecoveryCode(code));
    expect(hashRecoveryCode(code)).toMatch(/^[0-9a-f]{64}$/);
  });
});
