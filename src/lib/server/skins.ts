import { and, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from './db';
import {
  instanceFiles,
  instanceReleases,
  minecraftAccounts,
  privateInstances,
  releases,
  skinTextures,
  userSkins,
  users,
  type SkinModel,
} from './db/schema';
import { putBuffer, remove } from './instances/storage';
import type { LookupKey } from './skin-identity';
import { MAX_TEXTURE_BYTES, processTexture, textureSha, type TextureKind } from './skin-image';

/** The raw upload body, or null when it is empty or larger than a texture may be. */
export async function readUpload(request: Request): Promise<{ ok: true; data: Uint8Array } | { ok: false; status: number; error: string }> {
  const tooBig = { ok: false as const, status: 413, error: 'La imagen pesa demasiado (máximo 256 KB).' };
  if (Number(request.headers.get('content-length') ?? 0) > MAX_TEXTURE_BYTES) return tooBig;
  if (!request.body) return { ok: false, status: 400, error: 'Archivo vacío.' };
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_TEXTURE_BYTES) {
      await reader.cancel().catch(() => {});
      return tooBig;
    }
    chunks.push(value);
  }
  if (!size) return { ok: false, status: 400, error: 'Archivo vacío.' };
  return { ok: true, data: Buffer.concat(chunks) };
}

/** What a client needs to show a player: texture hashes (null keeps the player's own) and the arm model. */
export type SkinInfo = { skin: string | null; model: SkinModel; cape: string | null };

const MOJANG_PROFILE = 'https://api.minecraftservices.com/minecraft/profile';

export function isSkinModel(value: string): value is SkinModel {
  return value === 'classic' || value === 'slim';
}

export async function getSkin(userId: string): Promise<SkinInfo> {
  const [row] = await db.select().from(userSkins).where(eq(userSkins.userId, userId)).limit(1);
  return toInfo(row);
}

function toInfo(row?: { skinSha: string | null; model: SkinModel; capeSha: string | null }): SkinInfo {
  return { skin: row?.skinSha ?? null, model: row?.model ?? 'classic', cape: row?.capeSha ?? null };
}

/** Validates, re-encodes and stores an upload, then makes it the user's skin or cape. */
export async function uploadTexture(userId: string, kind: TextureKind, data: Uint8Array, model?: SkinModel) {
  const result = processTexture(kind, data);
  if (!result.ok) return result;
  const sha256 = textureSha(result.png);
  const values = kind === 'skin' ? { skinSha: sha256, ...(model ? { model } : {}) } : { capeSha: sha256 };
  // Under the same lock as the clean-up, so it can never delete the blob between storing it and wearing it.
  await db.transaction(async (tx) => {
    await lockTexture(tx, sha256);
    await tx
      .insert(skinTextures)
      .values({ sha256, uploadedAt: new Date() })
      .onConflictDoUpdate({ target: skinTextures.sha256, set: { uploadedAt: new Date() } });
    await putBuffer(result.png);
    await tx
      .insert(userSkins)
      .values({ userId, ...values, updatedAt: new Date() })
      .onConflictDoUpdate({ target: userSkins.userId, set: { ...values, updatedAt: new Date() } });
  });
  return { ok: true as const, info: await getSkin(userId) };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Transaction-scoped lock on one texture hash, shared by uploads and the clean-up. */
async function lockTexture(tx: Tx, sha256: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'skin:' + sha256}, 0))`);
}

/**
 * Skin images are kept on disk this long after their last upload even when nobody wears them, so going back to a
 * previous skin does not store it again. They are not served meanwhile: `/api/skins/textures` only serves images
 * someone wears, so a removal or an admin take-down is immediate.
 */
export const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes skin and cape images nobody wears any more: replaced, removed, taken down by an admin or left by a deleted
 * account. Only blobs stored as skins are considered (see `skinTextures`), and a blob that an instance file, an
 * instance release or a launcher release also uses stays in the store. Returns how many images were removed.
 */
export async function purgeOrphanTextures(now = new Date()) {
  const cutoff = new Date(now.getTime() - ORPHAN_GRACE_MS);
  const worn = db
    .select({ sha: sql`1` })
    .from(userSkins)
    .where(or(eq(userSkins.skinSha, skinTextures.sha256), eq(userSkins.capeSha, skinTextures.sha256)));
  const candidates = await db
    .select({ sha256: skinTextures.sha256 })
    .from(skinTextures)
    .where(and(lt(skinTextures.uploadedAt, cutoff), sql`not exists ${worn}`))
    .limit(500);

  let removed = 0;
  for (const { sha256 } of candidates) {
    const deleted = await db.transaction(async (tx) => {
      await lockTexture(tx, sha256);
      // Checked again under the lock: someone may have uploaded or put on this image meanwhile.
      const [row] = await tx
        .delete(skinTextures)
        .where(
          and(
            eq(skinTextures.sha256, sha256),
            lt(skinTextures.uploadedAt, cutoff),
            sql`not exists (select 1 from ${userSkins} where ${userSkins.skinSha} = ${sha256} or ${userSkins.capeSha} = ${sha256})`,
          ),
        )
        .returning({ sha256: skinTextures.sha256 });
      if (!row || (await usedOutsideSkins(tx, sha256))) return false;
      await remove(sha256);
      return true;
    });
    if (deleted) removed++;
  }
  if (removed) console.info(`[takumi] Imágenes de skins huérfanas borradas: ${removed}.`);
  return removed;
}

/** The store is shared with private instances and launcher releases: their blobs are never deleted from here. */
async function usedOutsideSkins(tx: Tx, sha256: string) {
  const [file] = await tx.select({ sha: instanceFiles.sha256 }).from(instanceFiles).where(eq(instanceFiles.sha256, sha256)).limit(1);
  if (file) return true;
  const [release] = await tx.select({ id: releases.id }).from(releases).where(eq(releases.sha256, sha256)).limit(1);
  if (release) return true;
  const [cover] = await tx
    .select({ id: privateInstances.id })
    .from(privateInstances)
    .where(eq(privateInstances.imageSha, sha256))
    .limit(1);
  if (cover) return true;
  // Published manifests list their files by hash; old releases keep pointing at blobs the draft no longer has.
  const [manifest] = await tx
    .select({ id: instanceReleases.id })
    .from(instanceReleases)
    .where(sql`strpos(${instanceReleases.manifest}, ${sha256}) > 0`)
    .limit(1);
  return !!manifest;
}

export async function setModel(userId: string, model: SkinModel) {
  await db
    .insert(userSkins)
    .values({ userId, model, updatedAt: new Date() })
    .onConflictDoUpdate({ target: userSkins.userId, set: { model, updatedAt: new Date() } });
  return getSkin(userId);
}

/** Removes the skin or cape; the player goes back to their own (or the default) one. */
export async function clearTexture(userId: string, kind: TextureKind) {
  const set = kind === 'skin' ? { skinSha: null } : { capeSha: null };
  await db.update(userSkins).set({ ...set, updatedAt: new Date() }).where(eq(userSkins.userId, userId));
  return getSkin(userId);
}

/** True when some user currently wears this texture: only those blobs are served publicly. */
export async function isPublicTexture(sha: string) {
  const [row] = await db
    .select({ userId: userSkins.userId })
    .from(userSkins)
    .where(or(eq(userSkins.skinSha, sha), eq(userSkins.capeSha, sha)))
    .limit(1);
  return !!row;
}

/** Skins for a batch of players (id -> info, or null when the player is not a Takumi user with a skin or cape). */
export async function lookupSkins(players: { uuid: string; key: LookupKey | null }[]) {
  const result: Record<string, SkinInfo | null> = {};
  for (const player of players) result[player.uuid] = null;

  const active = and(isNull(users.bannedAt), isNull(users.deletionRequestedAt));
  const premium = players.flatMap((p) => (p.key?.kind === 'premium' ? [p.key.uuid] : []));
  const offline = players.flatMap((p) => (p.key?.kind === 'offline' ? [p.key] : []));

  if (premium.length) {
    const rows = await db
      .select({ uuid: minecraftAccounts.uuid, skinSha: userSkins.skinSha, model: userSkins.model, capeSha: userSkins.capeSha })
      .from(minecraftAccounts)
      .innerJoin(users, eq(users.id, minecraftAccounts.userId))
      .innerJoin(userSkins, eq(userSkins.userId, users.id))
      .where(and(inArray(minecraftAccounts.uuid, premium), active));
    for (const row of rows) result[row.uuid] = present(toInfo(row));
  }

  if (offline.length) {
    const names = offline.map((key) => key.name.toLowerCase());
    const rows = await db
      .select({ username: users.username, skinSha: userSkins.skinSha, model: userSkins.model, capeSha: userSkins.capeSha })
      .from(users)
      .innerJoin(userSkins, eq(userSkins.userId, users.id))
      .where(and(inArray(sql`lower(${users.username})`, names), active));
    const byName = new Map(rows.map((row) => [row.username.toLowerCase(), row]));
    for (const key of offline) {
      const row = byName.get(key.name.toLowerCase());
      if (row) result[key.uuid] = present(toInfo(row));
    }
  }
  return result;
}

/** Null when the user chose neither a skin nor a cape, so clients leave the player untouched. */
function present(info: SkinInfo) {
  return info.skin || info.cape ? info : null;
}

/**
 * Links the premium account behind a Minecraft access token to `userId`. The token is only sent to Mojang to read the
 * profile id and is not stored. Linking again moves the account to the new user: whoever holds the token owns it.
 */
export async function linkMinecraftAccount(userId: string, accessToken: string): Promise<{ ok: true; uuid: string; name: string } | { ok: false; status: number; error: string }> {
  let response: Response;
  try {
    response = await fetch(MOJANG_PROFILE, {
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, status: 502, error: 'No se ha podido comprobar la cuenta con Mojang. Inténtalo más tarde.' };
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, status: 400, error: 'Mojang no ha aceptado la sesión de Minecraft.' };
  }
  if (response.status === 404) return { ok: false, status: 400, error: 'Esa cuenta de Microsoft no tiene Minecraft.' };
  if (!response.ok) return { ok: false, status: 502, error: 'Mojang no responde. Inténtalo más tarde.' };
  const profile = (await response.json().catch(() => null)) as { id?: unknown; name?: unknown } | null;
  const uuid = typeof profile?.id === 'string' ? profile.id.toLowerCase() : '';
  const name = typeof profile?.name === 'string' ? profile.name : '';
  if (!/^[0-9a-f]{32}$/.test(uuid) || !/^[A-Za-z0-9_]{1,16}$/.test(name)) {
    return { ok: false, status: 502, error: 'Mojang ha devuelto un perfil no válido.' };
  }
  await db
    .insert(minecraftAccounts)
    .values({ uuid, userId, name, verifiedAt: new Date() })
    .onConflictDoUpdate({ target: minecraftAccounts.uuid, set: { userId, name, verifiedAt: new Date() } });
  return { ok: true, uuid, name };
}

export async function linkedAccounts(userId: string) {
  return db
    .select({ uuid: minecraftAccounts.uuid, name: minecraftAccounts.name, verifiedAt: minecraftAccounts.verifiedAt })
    .from(minecraftAccounts)
    .where(eq(minecraftAccounts.userId, userId));
}

export async function unlinkMinecraftAccount(userId: string, uuid: string) {
  await db.delete(minecraftAccounts).where(and(eq(minecraftAccounts.userId, userId), eq(minecraftAccounts.uuid, uuid)));
}
