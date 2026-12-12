import type { Cookies } from '@sveltejs/kit';

/**
 * Remembers that the visitor has read the cookie notice. The website only sets necessary cookies, so there is nothing
 * to accept or reject: the notice informs. An optional cookie (analytics, ads…) would need consent before it is set.
 */
export const NOTICE_COOKIE = 'takumi_cookies';
const YEAR = 365 * 24 * 60 * 60;

export function noticeSeen(cookies: Cookies) {
  return cookies.get(NOTICE_COOKIE) !== undefined;
}

export function rememberNotice(cookies: Cookies) {
  cookies.set(NOTICE_COOKIE, '1', { path: '/', httpOnly: true, sameSite: 'lax', maxAge: YEAR });
}
