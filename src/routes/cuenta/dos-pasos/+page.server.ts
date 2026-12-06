import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { verifyPassword } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { requireUser } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, twoFactorLimiter } from '$lib/server/rate-limit';
import {
  confirmSetup,
  disableTwoFactor,
  pendingSetup,
  regenerateRecoveryCodes,
  twoFactorStatus,
  verifySecondFactor,
} from '$lib/server/two-factor';
import type { Actions, PageServerLoad } from './$types';

const WRONG_CODE = 'El código no es correcto. Comprueba que la hora de tu móvil es automática y prueba con el siguiente.';

export const load: PageServerLoad = async (event) => {
  const user = requireUser(event);
  // The page carries the secret while setting up: never keep it in a cache.
  event.setHeaders({ 'cache-control': 'no-store' });
  const status = await twoFactorStatus(user.id);
  const setup = status.enabled ? null : await pendingSetup(user.id, user.username);
  return {
    status,
    setup: setup && { secret: setup.secret, qrSvg: setup.qrSvg },
    required: user.role !== 'user',
    usedRecovery: event.url.searchParams.has('recuperacion'),
  };
};

async function passwordMatches(userId: string, password: string) {
  const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId));
  return !!row && (await verifyPassword(row.hash, password));
}

function codeFrom(form: FormData) {
  return String(form.get('code') ?? '').trim();
}

export const actions: Actions = {
  enable: async (event) => {
    const user = requireUser(event);
    if (!twoFactorLimiter.take(user.id)) return fail(429, { action: 'enable', error: RATE_LIMIT_MESSAGE });
    const codes = await confirmSetup(user.id, codeFrom(await event.request.formData()));
    if (!codes) return fail(400, { action: 'enable', error: WRONG_CODE });
    return { action: 'enable', success: 'Verificación en dos pasos activada.', recoveryCodes: codes };
  },

  regenerate: async (event) => {
    const user = requireUser(event);
    if (!twoFactorLimiter.take(user.id)) return fail(429, { action: 'regenerate', error: RATE_LIMIT_MESSAGE });
    if (!(await verifySecondFactor(user.id, codeFrom(await event.request.formData())))) {
      return fail(400, { action: 'regenerate', error: WRONG_CODE });
    }
    const codes = await regenerateRecoveryCodes(user.id);
    return { action: 'regenerate', success: 'Códigos nuevos generados. Los anteriores ya no sirven.', recoveryCodes: codes };
  },

  disable: async (event) => {
    const user = requireUser(event);
    const form = await event.request.formData();
    if (!(await passwordMatches(user.id, String(form.get('password') ?? '')))) {
      return fail(400, { action: 'disable', error: 'La contraseña no es correcta.' });
    }
    if (!twoFactorLimiter.take(user.id)) return fail(429, { action: 'disable', error: RATE_LIMIT_MESSAGE });
    if (!(await verifySecondFactor(user.id, codeFrom(form)))) return fail(400, { action: 'disable', error: WRONG_CODE });
    await disableTwoFactor(user.id);
    return { action: 'disable', success: 'Verificación en dos pasos desactivada.' };
  },
};
