import { fail } from '@sveltejs/kit';
import { confirmEmail, isLinkValid } from '$lib/server/email/account';
import type { Actions, PageServerLoad } from './$types';

const INVALID = 'Este enlace no es válido o ha caducado.';

/** Opening the link only shows a button: mail scanners open links too, and they must not confirm anything. */
export const load: PageServerLoad = async ({ params }) => ({
  problem: (await isLinkValid(params.token, 'verify_email')) ? null : INVALID,
});

export const actions: Actions = {
  default: async ({ params }) => {
    if (!(await confirmEmail(params.token))) return fail(400, { error: INVALID });
    return { confirmed: true };
  },
};
