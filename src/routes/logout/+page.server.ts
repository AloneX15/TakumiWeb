import { redirect } from '@sveltejs/kit';
import { deleteSession } from '$lib/server/auth';
import { clearSessionCookie, readSessionCookie } from '$lib/server/session-cookie';
import { localizePath } from '$lib/i18n/core';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => redirect(303, localizePath('/', locals.locale));

export const actions: Actions = {
  default: async (event) => {
    const token = readSessionCookie(event);
    if (token) await deleteSession(token);
    clearSessionCookie(event);
    redirect(303, localizePath('/', event.locals.locale));
  },
};
