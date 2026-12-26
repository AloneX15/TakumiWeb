import { fail } from '@sveltejs/kit';
import { sendPasswordResetInBackground } from '$lib/server/email/account';
import { emailEnabled } from '$lib/server/email/send';
import { clientKey } from '$lib/server/guards';
import { RATE_LIMIT_MESSAGE, resetAddressLimiter, resetEmailLimiter } from '$lib/server/rate-limit';
import { checkEmail, normalizeEmail } from '$lib/validation';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ enabled: emailEnabled() });

export const actions: Actions = {
  /** Answers the same whether or not the e-mail has an account. */
  default: async (event) => {
    const email = normalizeEmail(String((await event.request.formData()).get('email') ?? ''));
    const problem = checkEmail(email);
    if (problem) return fail(400, { email, error: problem });
    if (!resetAddressLimiter.take(clientKey(event)) || !resetEmailLimiter.take(email)) {
      return fail(429, { email, error: RATE_LIMIT_MESSAGE });
    }
    if (emailEnabled()) sendPasswordResetInBackground(email, event.url.origin, event.locals.locale);
    return { sent: true };
  },
};
