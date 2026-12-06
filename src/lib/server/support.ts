import { env } from '$env/dynamic/private';
import { deletionDeadline } from '$lib/account-deletion';
import { formatDate } from '$lib/format';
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

/** What a user whose account is being deleted sees when they try to sign in. */
export function pendingDeletionMessage(requestedAt: Date) {
  return (
    `Esta cuenta se va a eliminar y se borrará definitivamente el ${formatDate(deletionDeadline(requestedAt))}. ` +
    `Si quieres recuperarla, ${supportHint()} antes de esa fecha.`
  );
}
