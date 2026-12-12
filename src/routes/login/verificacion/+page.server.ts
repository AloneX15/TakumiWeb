import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { createSession, deleteSession } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { safeNext } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, twoFactorLimiter } from '$lib/server/rate-limit';
import { readSessionCookie, writeSessionCookie } from '$lib/server/session-cookie';
import { challengeUser, deleteChallenge, failChallenge, verifySecondFactor } from '$lib/server/two-factor';
import { CHALLENGE_COOKIE, challengeCookiePath } from '$lib/server/two-factor/cookie';
import { localizePath } from '$lib/i18n/core';
import type { Actions, PageServerLoad } from './$types';

const EXPIRED = 'La verificación ha caducado. Vuelve a escribir tu contraseña.';

/** Second step of the website sign-in: the code from the authenticator app, or a recovery code. */
export const load: PageServerLoad = async ({ cookies, locals, url }) => {
  if (locals.user) redirect(303, safeNext(url.searchParams.get('next'), localizePath('/', locals.locale)));
  if (!(await challengeUser(cookies.get(CHALLENGE_COOKIE)))) redirect(303, `${localizePath('/login', locals.locale)}${url.search}`);
};

export const actions: Actions = {
  default: async (event) => {
    const token = event.cookies.get(CHALLENGE_COOKIE);
    const userId = await challengeUser(token);
    if (!token || !userId) return fail(400, { error: EXPIRED, expired: true });
    if (!twoFactorLimiter.take(userId)) return fail(429, { error: RATE_LIMIT_MESSAGE });

    const code = String((await event.request.formData()).get('code') ?? '').trim();
    if (!code) return fail(400, { error: 'Escribe el código.' });
    const method = await verifySecondFactor(userId, code);
    if (!method) {
      await failChallenge(token);
      return fail(400, { error: 'El código no es correcto.' });
    }
    await deleteChallenge(token);
    const { locale } = event.locals;
    event.cookies.delete(CHALLENGE_COOKIE, { path: challengeCookiePath(locale) });

    // The account may have been suspended or put up for deletion since the password was checked.
    const [user] = await db
      .select({ bannedAt: users.bannedAt, deletionRequestedAt: users.deletionRequestedAt })
      .from(users)
      .where(eq(users.id, userId));
    if (!user || user.bannedAt || user.deletionRequestedAt) return fail(403, { error: EXPIRED, expired: true });

    const previous = readSessionCookie(event);
    if (previous) await deleteSession(previous);
    const { token: session, expiresAt } = await createSession(userId, 'web', event.request.headers.get('user-agent'));
    writeSessionCookie(event, session, expiresAt);
    // After using a recovery code, show how many are left.
    redirect(
      303,
      method === 'recovery'
        ? `${localizePath('/cuenta/dos-pasos', locale)}?recuperacion`
        : safeNext(event.url.searchParams.get('next'), localizePath('/', locale)),
    );
  },
};
