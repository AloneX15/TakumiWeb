import { json } from '@sveltejs/kit';
import { apiError, readJson, str } from './guards';
import { RATE_LIMIT_MESSAGE, RateLimiter } from './rate-limit';
import { isTextureKind } from './skin-image';
import { clearTexture, getSkin, isSkinModel, readUpload, setModel, uploadTexture } from './skins';

/**
 * The skin endpoints shared by the website (cookie session, /cuenta/skin) and the launcher (Bearer token,
 * /api/launcher/skin). Both answer `{ skin, model, cape }` with texture hashes, or `{ error }`.
 */

/**
 * Every upload is kept as a new blob, so uploads are limited per user (web and launcher together). Changing the arm
 * model or removing a texture stores nothing and is not limited.
 */
const uploadLimiter = new RateLimiter(30, 60 * 60 * 1000);

export async function getHandler(userId: string) {
  return json(await getSkin(userId));
}

/** PUT ?kind=skin|cape[&model=classic|slim] with the PNG as the raw body. */
export async function putHandler(userId: string, request: Request, url: URL) {
  const kind = url.searchParams.get('kind') ?? '';
  if (!isTextureKind(kind)) return apiError(400, 'Indica si subes una skin o una capa.');
  const rawModel = url.searchParams.get('model');
  if (rawModel !== null && !isSkinModel(rawModel)) return apiError(400, 'El modelo tiene que ser «classic» o «slim».');
  if (!uploadLimiter.take(userId)) return apiError(429, RATE_LIMIT_MESSAGE);
  const upload = await readUpload(request);
  if (!upload.ok) return apiError(upload.status, upload.error);
  const result = await uploadTexture(userId, kind, upload.data, rawModel ?? undefined);
  return result.ok ? json(result.info) : apiError(400, result.error);
}

/** PATCH { model } changes the arm model without uploading the skin again. */
export async function patchHandler(userId: string, request: Request) {
  const model = str((await readJson(request)).model);
  if (!isSkinModel(model)) return apiError(400, 'El modelo tiene que ser «classic» o «slim».');
  return json(await setModel(userId, model));
}

/** DELETE ?kind=skin|cape */
export async function deleteHandler(userId: string, url: URL) {
  const kind = url.searchParams.get('kind') ?? '';
  if (!isTextureKind(kind)) return apiError(400, 'Indica si quitas la skin o la capa.');
  return json(await clearTexture(userId, kind));
}
