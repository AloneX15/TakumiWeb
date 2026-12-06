import { json } from '@sveltejs/kit';
import { checkCredentials, createSession, publicUser } from '$lib/server/auth';
import { apiError, clientKey, readJson, str } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, takeLoginAttempt, twoFactorLimiter } from '$lib/server/rate-limit';
import { verifySecondFactor } from '$lib/server/two-factor';
import type { RequestHandler } from './$types';

const CODE_REQUIRED =
  'Esta cuenta tiene activada la verificación en dos pasos. Escribe el código de tu app de autenticación ' +
  '(si el launcher no te lo pide, actualízalo).';
const CODE_WRONG = 'El código de verificación no es correcto.';

/**
 * POST /api/launcher/login  { user, password, device?, code? }
 * -> 200 { token, expires_at, user: { id, username, email, role } }
 * -> 401 { error, two_factor_required: true }  the account has 2FA: send `code` (authenticator or recovery code)
 * -> 400/401/403/429 { error }
 */
export const POST: RequestHandler = async (event) => {
  const body = await readJson(event.request);
  const login = str(body.user).trim();
  const password = str(body.password);
  if (!login || !password) return apiError(400, 'Escribe tu usuario o correo y tu contraseña.');
  if (!takeLoginAttempt(clientKey(event), login)) return apiError(429, RATE_LIMIT_MESSAGE);

  const result = await checkCredentials(login, password);
  if (!result.ok) return apiError(result.status, result.message);

  if (result.user.totpEnabledAt) {
    const code = str(body.code).trim();
    if (!code) return json({ error: CODE_REQUIRED, two_factor_required: true }, { status: 401 });
    if (!twoFactorLimiter.take(result.user.id)) return apiError(429, RATE_LIMIT_MESSAGE);
    if (!(await verifySecondFactor(result.user.id, code))) {
      return json({ error: CODE_WRONG, two_factor_required: true }, { status: 401 });
    }
  }

  const device = str(body.device).trim() || 'Takumi Launcher';
  const { token, expiresAt } = await createSession(result.user.id, 'launcher', device);
  return json({ token, expires_at: expiresAt.toISOString(), user: publicUser(result.user) });
};
