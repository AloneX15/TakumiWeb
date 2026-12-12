import { env } from '$env/dynamic/private';
import { deletionDeadline } from '$lib/account-deletion';
import { formatDate } from '$lib/format';
import { formatDateIn } from '$lib/i18n/core';
import { checkEmail } from '$lib/validation';

/** Optional support address shown to users (SUPPORT_EMAIL). */
export function supportEmail(): string | null {
  const value = env.SUPPORT_EMAIL?.trim() ?? '';
  return value && checkEmail(value) === null ? value : null;
}

function supportHint() {
  const email = supportEmail();
  return email ? `escribe al soporte técnico (${email})` : 'contacta con el soporte técnico de Takumi';
}

/** The same message in English, for the English sign-in page (the API always answers in Spanish). */
export function pendingDeletionMessageEn(deadline: Date) {
  const email = supportEmail();
  const hint = email ? `write to support (${email})` : 'contact Takumi support';
  return `This account is going to be deleted and will be erased for good on ${formatDateIn('en', deadline)}. If you want it back, ${hint} before that date.`;
}

/** What a user whose account is being deleted sees when they try to sign in. */
export function pendingDeletionMessage(requestedAt: Date) {
  return (
    `Esta cuenta se va a eliminar y se borrará definitivamente el ${formatDate(deletionDeadline(requestedAt))}. ` +
    `Si quieres recuperarla, ${supportHint()} antes de esa fecha.`
  );
}
