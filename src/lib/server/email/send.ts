import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

/** Sends e-mails with the Resend API (https://resend.com/docs/api-reference/emails/send-email). */

const ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

export type Email = { to: string; subject: string; text: string; html: string };

/** EMAIL_FROM, or no-reply@<site host>: the domain lives only in ORIGIN. */
function sender(): string | null {
  const from = env.EMAIL_FROM?.trim();
  if (from) return from;
  const origin = env.ORIGIN?.trim() ?? '';
  const host = URL.canParse(origin) ? new URL(origin).hostname : '';
  return host.includes('.') ? `Takumi Launcher <no-reply@${host}>` : null;
}

function config() {
  const key = env.RESEND_API_KEY?.trim();
  const from = sender();
  return key && from ? { key, from } : null;
}

/** False when the site cannot send e-mails; the pages then hide what depends on them. */
export function emailEnabled(): boolean {
  return dev || config() !== null;
}

/** Never throws. Returns whether Resend accepted the message. Addresses and links are not logged in production. */
export async function sendEmail(email: Email): Promise<boolean> {
  const settings = config();
  if (!settings) {
    if (dev) console.info(`[takumi] Correo sin enviar (falta RESEND_API_KEY) para ${email.to}:\n${email.text}`);
    return dev;
  }
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { authorization: `Bearer ${settings.key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: settings.from, to: [email.to], subject: email.subject, text: email.text, html: email.html }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) {
      await response.body?.cancel();
      return true;
    }
    // Only the error's name: its message can repeat the recipient's address.
    const body = (await response.json().catch(() => null)) as { name?: unknown } | null;
    console.error(`[takumi] Resend ha rechazado un correo: ${response.status} ${String(body?.name ?? '')}`.trimEnd());
  } catch (error) {
    console.error(`[takumi] No se pudo enviar un correo con Resend: ${error instanceof Error ? error.message : error}`);
  }
  return false;
}
