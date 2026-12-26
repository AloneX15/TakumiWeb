import { fail, redirect } from '@sveltejs/kit';
import { isLinkValid, resetPassword } from '$lib/server/email/account';
import { localizePath } from '$lib/i18n/core';
import { checkPassword } from '$lib/validation';
import type { Actions, PageServerLoad } from './$types';

const INVALID = 'Este enlace no es válido o ha caducado.';

export const load: PageServerLoad = async ({ params }) => ({
  problem: (await isLinkValid(params.token, 'reset_password')) ? null : INVALID,
});

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const password = String(form.get('password') ?? '');
    if (password !== String(form.get('confirm') ?? '')) return fail(400, { error: 'Las contraseñas no coinciden.' });
    const problem = checkPassword(password);
    if (problem) return fail(400, { error: problem });
    if (!(await resetPassword(event.params.token, password))) return fail(400, { error: INVALID });
    // Through the sign-in page, which also asks for the second factor when the account has one.
    redirect(303, `${localizePath('/login', event.locals.locale)}?restablecida`);
  },
};
