import type { Cookies } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { SECURE_SESSION_COOKIE, clearSessionCookie, readSessionCookie, writeSessionCookie } from './session-cookie';

const OLD = 'takumi_session';
const EXPIRES = new Date('2027-01-01T00:00:00Z');

/** A browser's cookies as a request sees them, with what the response writes. */
function visit(origin: string, jar: Record<string, string>) {
  const options: Record<string, Parameters<Cookies['set']>[2]> = {};
  const cookies = {
    get: (name: string) => jar[name],
    set: (name: string, value: string, opts: Parameters<Cookies['set']>[2]) => {
      jar[name] = value;
      options[name] = opts;
    },
    delete: (name: string) => {
      delete jar[name];
    },
  } as unknown as Cookies;
  return { event: { cookies, url: new URL(origin) }, jar, options };
}

describe('session cookie', () => {
  it('meets the rules of __Host- cookies on https', () => {
    const { event, jar, options } = visit('https://example.com', {});
    writeSessionCookie(event, 'token', EXPIRES);
    expect(jar).toEqual({ '__Host-takumi_session': 'token' });
    expect(options[SECURE_SESSION_COOKIE]).toEqual({ path: '/', httpOnly: true, sameSite: 'lax', expires: EXPIRES });
    expect(readSessionCookie(event)).toBe('token');
  });

  it('keeps the plain name on http, where browsers refuse __Host-', () => {
    const { event, jar } = visit('http://localhost:5173', {});
    writeSessionCookie(event, 'token', EXPIRES);
    expect(jar).toEqual({ [OLD]: 'token' });
    expect(readSessionCookie(event)).toBe('token');
    clearSessionCookie(event);
    expect(jar).toEqual({});
  });

  it('replaces a cookie with the old name without signing the user out', () => {
    const { event, jar } = visit('https://example.com', { [OLD]: 'token' });
    expect(readSessionCookie(event)).toBe('token');
    writeSessionCookie(event, 'token', EXPIRES);
    expect(jar).toEqual({ [SECURE_SESSION_COOKIE]: 'token' });
  });

  it('prefers the protected cookie over one another site could have planted', () => {
    const { event } = visit('https://example.com', { [OLD]: 'planted', [SECURE_SESSION_COOKIE]: 'own' });
    expect(readSessionCookie(event)).toBe('own');
  });

  it('signs out of both names', () => {
    const { event, jar } = visit('https://example.com', { [OLD]: 'a', [SECURE_SESSION_COOKIE]: 'b' });
    clearSessionCookie(event);
    expect(jar).toEqual({});
  });
});
