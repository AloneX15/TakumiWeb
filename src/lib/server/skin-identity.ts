import { createHash } from 'node:crypto';

/**
 * Who a player in a Minecraft world is, as far as skins go. The game only knows the profile (id + name) the server
 * sent, so:
 * - offline-mode ids (version 3) are derived from the name; they map to the Takumi user with that name, but only when
 *   the id really is the offline id of that exact name;
 * - premium ids (version 4) map to the Takumi user that linked that Microsoft account from the launcher.
 */

export const MAX_LOOKUP = 64;
const UUID = /^[0-9a-f]{32}$/;
const MC_NAME = /^[A-Za-z0-9_]{1,16}$/;

export type LookupKey = { kind: 'offline'; uuid: string; name: string } | { kind: 'premium'; uuid: string };

/** Lowercase id without dashes, or null when it is not a UUID. */
export function normalizeUuid(value: unknown) {
  if (typeof value !== 'string') return null;
  const id = value.replaceAll('-', '').toLowerCase();
  return UUID.test(id) ? id : null;
}

/** UUID.nameUUIDFromBytes("OfflinePlayer:" + name): the id an offline-mode server gives this name. */
export function offlineUuid(name: string) {
  const digest = createHash('md5').update(`OfflinePlayer:${name}`, 'utf8').digest();
  digest[6] = (digest[6] & 0x0f) | 0x30;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  return digest.toString('hex');
}

/** How to look this player up, or null when the profile cannot belong to a Takumi user. */
export function lookupKey(rawUuid: unknown, rawName: unknown): LookupKey | null {
  const uuid = normalizeUuid(rawUuid);
  if (!uuid) return null;
  const version = uuid[12];
  if (version === '4') return { kind: 'premium', uuid };
  if (version === '3' && typeof rawName === 'string' && MC_NAME.test(rawName) && offlineUuid(rawName) === uuid) {
    return { kind: 'offline', uuid, name: rawName };
  }
  return null;
}

/** Parses the body of POST /api/skins/lookup into lookup keys; unknown profiles are kept so they answer null. */
export function parseLookup(body: Record<string, unknown>): { ok: true; players: { uuid: string; key: LookupKey | null }[] } | { ok: false; error: string } {
  const list = body.players;
  if (!Array.isArray(list)) return { ok: false, error: 'Falta la lista de jugadores.' };
  if (list.length > MAX_LOOKUP) return { ok: false, error: `Como máximo ${MAX_LOOKUP} jugadores por consulta.` };
  const players: { uuid: string; key: LookupKey | null }[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const { uuid: rawUuid, name } = entry as Record<string, unknown>;
    const uuid = normalizeUuid(rawUuid);
    if (!uuid || seen.has(uuid)) continue;
    seen.add(uuid);
    players.push({ uuid, key: lookupKey(uuid, name) });
  }
  return { ok: true, players };
}
