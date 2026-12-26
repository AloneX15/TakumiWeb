import { fail, redirect } from '@sveltejs/kit';
import { checkCredentials, createSession, deleteSession } from '$lib/server/auth';
import { emailEnabled } from '$lib/server/email/send';
import { clientKey, safeNext } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, takeLoginAttempt } from '$lib/server/rate-limit';
import { readSessionCookie, writeSessionCookie } from '$lib/server/session-cookie';
import { createChallenge } from '$lib/server/two-factor';
import { CHALLENGE_COOKIE, challengeCookieOptions } from '$lib/server/two-factor/cookie';
import { localizePath } from '$lib/i18n/core';
import { pendingDeletionMessageEn } from '$lib/server/support';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
  if (locals.user) redirect(303, safeNext(url.searchParams.get('next'), localizePath('/', locals.locale)));
  return { canReset: emailEnabled(), passwordReset: url.searchParams.has('restablecida') };
};

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const login = String(form.get('login') ?? '').trim();
    const password = String(form.get('password') ?? '');

    if (!login || !password) return fail(400, { login, error: 'Escribe tu usuario o correo y tu contraseña.' });
    if (!takeLoginAttempt(clientKey(event), login)) return fail(429, { login, error: RATE_LIMIT_MESSAGE });

    const result = await checkCredentials(login, password);
    if (!result.ok) {
      const english = event.locals.locale === 'en' && result.deletionDeadline;
      return fail(result.status, { login, error: english ? pendingDeletionMessageEn(english) : result.message });
    }

    // With 2FA on, the password alone opens nothing: the session is created once the code is checked.
    if (result.user.totpEnabledAt) {
      const { token, expiresAt } = await createChallenge(result.user.id);
      event.cookies.set(CHALLENGE_COOKIE, token, challengeCookieOptions(expiresAt, event.locals.locale));
      redirect(303, `${localizePath('/login/verificacion', event.locals.locale)}${event.url.search}`);
    }

    // The new cookie replaces any previous one: close that session instead of leaving it orphaned.
    const previous = readSessionCookie(event);
    if (previous) await deleteSession(previous);

    const { token, expiresAt } = await createSession(
      result.user.id,
      'web',
      event.request.headers.get('user-agent'),
    );
    writeSessionCookie(event, token, expiresAt);
    redirect(303, safeNext(event.url.searchParams.get('next'), localizePath('/', event.locals.locale)));
  },
};
