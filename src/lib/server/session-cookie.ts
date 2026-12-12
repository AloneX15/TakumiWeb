import type { Cookies } from '@sveltejs/kit';

/** The browser cookie that keeps a web session open. Everything that reads or writes it goes through here. */

/**
 * Browsers only accept a `__Host-` cookie that is `Secure`, has `Path=/` and no `Domain`, so another site under the
 * same domain cannot plant one here. Plain http (localhost) has no secure cookies: there it keeps the plain name.
 */
export const SECURE_SESSION_COOKIE = '__Host-takumi_session';
/**
 * Name on http, and the one used on https until December 2026. Those cookies are still accepted and replaced on the
 * next page, so nobody was signed out by the change. They last 30 days: from February 2027 on, https can ignore them.
 */
const PLAIN_NAME = 'takumi_session';

type CookieEvent = { cookies: Cookies; url: URL };

export function sessionCookieName(url: URL) {
  return url.protocol === 'https:' ? SECURE_SESSION_COOKIE : PLAIN_NAME;
}

export function readSessionCookie({ cookies, url }: CookieEvent): string | undefined {
  return cookies.get(sessionCookieName(url)) ?? cookies.get(PLAIN_NAME);
}

export function writeSessionCookie(event: CookieEvent, token: string, expires: Date) {
  const name = sessionCookieName(event.url);
  // SvelteKit adds Secure everywhere but on http://localhost.
  event.cookies.set(name, token, { path: '/', httpOnly: true, sameSite: 'lax', expires });
  if (name !== PLAIN_NAME) dropPlain(event.cookies);
}

export function clearSessionCookie({ cookies, url }: CookieEvent) {
  const name = sessionCookieName(url);
  cookies.delete(name, { path: '/' });
  if (name !== PLAIN_NAME) dropPlain(cookies);
}

function dropPlain(cookies: Cookies) {
  if (cookies.get(PLAIN_NAME) !== undefined) cookies.delete(PLAIN_NAME, { path: '/' });
}
