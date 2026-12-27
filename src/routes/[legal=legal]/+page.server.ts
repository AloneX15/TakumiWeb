import { redirect } from '@sveltejs/kit';
import { localizePath } from '$lib/i18n/core';
import { renderPublicMarkdown } from '$lib/server/content';
import { LEGAL_TEXTS, withContact } from '$lib/server/legal';
import { rememberNotice } from '$lib/server/notice-cookie';
import { safeNext } from '$lib/server/redirect';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals, url }) => {
  const { updatedAt, text } = LEGAL_TEXTS[params.legal];
  const { title, description, body } = text[locals.locale];
  return { title, description, updatedAt, html: renderPublicMarkdown(withContact(body, url.hostname)) };
};

export const actions: Actions = {
  /** The button of the cookie notice (CookieNotice.svelte), which is on every page: back to where it was pressed. */
  notice: async ({ cookies, locals, request }) => {
    const next = (await request.formData()).get('next');
    rememberNotice(cookies);
    redirect(303, safeNext(typeof next === 'string' ? next : null, localizePath('/', locals.locale)));
  },
};
