/** Browser cookie that carries a pending sign-in (correct password, second factor still to check). */
export const CHALLENGE_COOKIE = 'takumi_2fa';

import { localizePath, type Locale } from '$lib/i18n/core';

/**
 * Only sent to the sign-in pages of the language the user signed in with, and gone after a few minutes. Host-only
 * like the session cookie.
 */
export function challengeCookiePath(locale: Locale) {
  return localizePath('/login', locale);
}

export function challengeCookieOptions(expires: Date, locale: Locale) {
  return { path: challengeCookiePath(locale), httpOnly: true, sameSite: 'lax' as const, expires };
}
