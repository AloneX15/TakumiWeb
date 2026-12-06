/** Pure rules for Takumi Skins game tokens (no database), shared by game-tokens.ts and its tests. */

export const GAME_TOKEN_PREFIX = 'sktk_';
export const GAME_TOKEN_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
export const GAME_TOKEN_REQUIRED = 'Takumi Skins solo funciona desde Takumi Launcher.';
/** Prefix + 32 random bytes in base64url. */
const GAME_TOKEN = /^sktk_[A-Za-z0-9_-]{43}$/;

export function isGameTokenFormat(token: string) {
  return GAME_TOKEN.test(token);
}

/** A token never outlives the launcher session that issued it. */
export function gameTokenExpiry(now: number, sessionExpiresAt: Date) {
  return new Date(Math.min(now + GAME_TOKEN_LIFETIME_MS, sessionExpiresAt.getTime()));
}
