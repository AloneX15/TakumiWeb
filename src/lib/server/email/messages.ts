import type { Locale } from '$lib/i18n/core';
import type { EmailTokenPurpose } from '../db/schema';
import type { Email } from './send';

type Text = {
  subject: string;
  greeting: (username: string) => string;
  intro: string;
  button: string;
  notes: string[];
};

const FOOTER: Record<Locale, string> = {
  es: 'Si el botón no funciona, copia este enlace en tu navegador:',
  en: 'If the button does not work, copy this link into your browser:',
};

const TEXTS: Record<EmailTokenPurpose, Record<Locale, Text>> = {
  verify_email: {
    es: {
      subject: 'Confirma tu correo de Takumi',
      greeting: (username) => `Hola, ${username}:`,
      intro: 'Confirma que este correo es tuyo para poder recuperar tu cuenta de Takumi si olvidas la contraseña.',
      button: 'Confirmar mi correo',
      notes: ['El enlace caduca en 24 horas.', 'Si no has creado una cuenta en Takumi, ignora este mensaje.'],
    },
    en: {
      subject: 'Confirm your Takumi e-mail',
      greeting: (username) => `Hi ${username},`,
      intro: 'Confirm that this e-mail is yours so you can get back into your Takumi account if you forget your password.',
      button: 'Confirm my e-mail',
      notes: ['The link expires in 24 hours.', 'If you did not create a Takumi account, ignore this message.'],
    },
  },
  reset_password: {
    es: {
      subject: 'Restablece tu contraseña de Takumi',
      greeting: (username) => `Hola, ${username}:`,
      intro: 'Hemos recibido una petición para cambiar la contraseña de tu cuenta de Takumi.',
      button: 'Elegir una contraseña nueva',
      notes: [
        'El enlace caduca en 1 hora y solo sirve una vez.',
        'Si no lo has pedido tú, ignora este mensaje: tu contraseña sigue siendo la misma.',
      ],
    },
    en: {
      subject: 'Reset your Takumi password',
      greeting: (username) => `Hi ${username},`,
      intro: 'We received a request to change the password of your Takumi account.',
      button: 'Choose a new password',
      notes: [
        'The link expires in 1 hour and works only once.',
        'If you did not ask for this, ignore this message: your password stays the same.',
      ],
    },
  },
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function accountEmail(
  purpose: EmailTokenPurpose,
  locale: Locale,
  to: string,
  username: string,
  link: string,
): Email {
  const text = TEXTS[purpose][locale];
  const greeting = text.greeting(username);
  const href = escapeHtml(link);
  const paragraph = (content: string) => `<p style="margin:0 0 16px">${content}</p>`;
  return {
    to,
    subject: text.subject,
    text: [greeting, text.intro, `${text.button}: ${link}`, ...text.notes, 'Takumi Launcher'].join('\n\n'),
    html:
      `<!doctype html><html lang="${locale}"><body style="margin:0;padding:24px;font:16px/1.5 sans-serif;color:#1c1c1c">` +
      `<div style="max-width:480px;margin:0 auto">` +
      paragraph(escapeHtml(greeting)) +
      paragraph(escapeHtml(text.intro)) +
      paragraph(
        `<a href="${href}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1c1c1c;color:#fff;text-decoration:none">${escapeHtml(text.button)}</a>`,
      ) +
      text.notes.map((note) => paragraph(escapeHtml(note))).join('') +
      `<p style="margin:0;font-size:13px;color:#666">${escapeHtml(FOOTER[locale])}<br><a href="${href}" style="color:#666;word-break:break-all">${href}</a></p>` +
      `</div></body></html>`,
  };
}
