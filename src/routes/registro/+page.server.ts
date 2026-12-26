import { fail, redirect } from '@sveltejs/kit';
import { createSession } from '$lib/server/auth';
import { sendVerificationInBackground } from '$lib/server/email/account';
import { clientKey, safeNext } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, registerLimiter } from '$lib/server/rate-limit';
import { writeSessionCookie } from '$lib/server/session-cookie';
import { createUser } from '$lib/server/users';
import { localizePath } from '$lib/i18n/core';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
  if (locals.user) redirect(303, safeNext(url.searchParams.get('next'), localizePath('/', locals.locale)));
};

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const username = String(form.get('username') ?? '').trim();
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const confirm = String(form.get('confirm') ?? '');
    const values = { username, email };

    if (form.get('terms') !== 'on') return fail(400, { ...values, error: 'Debes aceptar las condiciones de uso.' });
    if (password !== confirm) return fail(400, { ...values, error: 'Las contraseñas no coinciden.' });
    if (!registerLimiter.take(clientKey(event))) return fail(429, { ...values, error: RATE_LIMIT_MESSAGE });

    const result = await createUser({ username, email, password, selfService: true });
    if (!result.ok) return fail(result.status, { ...values, error: result.error });

    // Signing up never waits for the e-mail service, nor fails with it: the account page can send the link again.
    sendVerificationInBackground(result.id, event.url.origin, event.locals.locale);

    const { token, expiresAt } = await createSession(result.id, 'web', event.request.headers.get('user-agent'));
    writeSessionCookie(event, token, expiresAt);
    redirect(303, `${localizePath('/cuenta', event.locals.locale)}?bienvenida=1`);
  },
};
