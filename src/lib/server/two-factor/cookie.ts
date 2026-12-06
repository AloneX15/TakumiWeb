/** Browser cookie that carries a pending sign-in (correct password, second factor still to check). */
export const CHALLENGE_COOKIE = 'takumi_2fa';

/** Only sent to the sign-in pages, and gone after a few minutes. Host-only like the session cookie. */
export function challengeCookieOptions(expires: Date) {
  return { path: '/login', httpOnly: true, sameSite: 'lax' as const, expires };
}
