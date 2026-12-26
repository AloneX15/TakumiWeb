import { localizePath, type Locale } from '$lib/i18n/core';
import type { EmailTokenPurpose } from '../db/schema';
import type { Email } from './send';

type Text = {
  subject: string;
  /** Shown by the inbox next to the subject. */
  preview: string;
  heading: string;
  intro: string;
  button: string;
  expires: string;
  notYou: string;
};

const TEXTS: Record<EmailTokenPurpose, Record<Locale, Text>> = {
  verify_email: {
    es: {
      subject: 'Confirma tu correo de Takumi',
      preview: 'Un clic y listo. El enlace caduca en 24 horas.',
      heading: 'Confirma tu correo',
      intro: 'Confirma que esta dirección es tuya. Así podrás recuperar tu cuenta de Takumi si olvidas la contraseña.',
      button: 'Confirmar mi correo',
      expires: 'El enlace caduca en 24 horas.',
      notYou: 'Si no has creado una cuenta en Takumi, ignora este mensaje.',
    },
    en: {
      subject: 'Confirm your Takumi e-mail',
      preview: 'One click and you are done. The link expires in 24 hours.',
      heading: 'Confirm your e-mail',
      intro: 'Confirm that this address is yours, so you can get back into your Takumi account if you forget your password.',
      button: 'Confirm my e-mail',
      expires: 'The link expires in 24 hours.',
      notYou: 'If you did not create a Takumi account, ignore this message.',
    },
  },
  reset_password: {
    es: {
      subject: 'Restablece tu contraseña de Takumi',
      preview: 'Elige una contraseña nueva. El enlace caduca en 1 hora.',
      heading: 'Elige una contraseña nueva',
      intro:
        'Hemos recibido una petición para cambiar la contraseña de tu cuenta de Takumi. Al cambiarla se cerrarán todas tus sesiones, también las del launcher.',
      button: 'Cambiar mi contraseña',
      expires: 'El enlace caduca en 1 hora y solo sirve una vez.',
      notYou: 'Si no lo has pedido tú, ignora este mensaje: tu contraseña sigue siendo la misma.',
    },
    en: {
      subject: 'Reset your Takumi password',
      preview: 'Choose a new password. The link expires in 1 hour.',
      heading: 'Choose a new password',
      intro:
        'We received a request to change the password of your Takumi account. Changing it signs you out everywhere, launcher included.',
      button: 'Change my password',
      expires: 'The link expires in 1 hour and works only once.',
      notYou: 'If you did not ask for this, ignore this message: your password stays the same.',
    },
  },
};

const COMMON = {
  es: {
    greeting: (username: string) => `Hola, ${username}:`,
    fallback: 'Si el botón no funciona, copia este enlace en tu navegador:',
    automatic: 'Mensaje automático de tu cuenta de Takumi. No respondas a este correo.',
    privacy: 'Política de privacidad',
  },
  en: {
    greeting: (username: string) => `Hi ${username},`,
    fallback: 'If the button does not work, copy this link into your browser:',
    automatic: 'Automatic message about your Takumi account. Please do not reply.',
    privacy: 'Privacy policy',
  },
} satisfies Record<Locale, unknown>;

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

export function accountEmail(
  purpose: EmailTokenPurpose,
  locale: Locale,
  to: string,
  username: string,
  link: string,
): Email {
  const text = TEXTS[purpose][locale];
  const common = COMMON[locale];
  const greeting = common.greeting(username);
  const { origin, host } = new URL(link);
  const privacy = origin + localizePath('/privacidad', locale);
  return {
    to,
    subject: text.subject,
    text: [
      greeting,
      text.intro,
      `${text.button}:\n${link}`,
      `${text.expires} ${text.notYou}`,
      `--\nTakumi Launcher · ${origin}\n${common.automatic}`,
    ].join('\n\n'),
    html: render({
      lang: locale,
      ...escapeAll({ ...text, greeting, link, origin, host, privacy }),
      ...escapeAll({ fallback: common.fallback, automatic: common.automatic, privacyLabel: common.privacy }),
    }),
  };
}

function escapeAll<T extends Record<string, string>>(values: T): T {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, escapeHtml(value)])) as T;
}

type Values = Record<
  | Exclude<keyof Text, 'subject'>
  | 'lang' | 'greeting' | 'link' | 'origin' | 'host' | 'privacy' | 'fallback' | 'automatic' | 'privacyLabel',
  string
>;

/**
 * Tables and inline styles, because Outlook and Gmail ignore most CSS. The logo's name is also text, since many
 * clients do not load images until the reader allows it. Every value is already escaped.
 */
function render(v: Values): string {
  return `<!doctype html>
<html lang="${v.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light">
<title>${v.heading}</title>
</head>
<body style="margin:0;padding:0;background:#f0f0f4">
<div style="display:none;max-height:0;overflow:hidden">${v.preview}</div>
<table ${TABLE} bgcolor="#f0f0f4"><tr><td align="center" style="padding:32px 16px">
<table ${TABLE} style="max-width:520px">
<tr><td bgcolor="#0d0d11" style="padding:20px 32px;border-radius:12px 12px 0 0;border-bottom:3px solid #dc143c">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:12px"><img src="${v.origin}/icon-192.png" width="40" height="40" alt="" style="display:block;border:0"></td>
<td style="${FONT};color:#ffffff"><span style="font-size:18px;line-height:20px;font-weight:700;letter-spacing:2px">TAKUMI</span><br><span style="font-size:13px;line-height:16px;color:#b4b4c0">Launcher</span></td>
</tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" style="padding:32px;border-radius:0 0 12px 12px;${FONT};font-size:16px;line-height:1.6;color:#33333d">
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;color:#0d0d11">${v.heading}</h1>
<p style="margin:0 0 12px">${v.greeting}</p>
<p style="margin:0 0 28px">${v.intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#dc143c" style="border-radius:8px">
<a href="${v.link}" style="display:inline-block;padding:14px 28px;${FONT};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${v.button}</a>
</td></tr></table>
<p style="margin:28px 0 0;font-size:14px;color:#5c5c69"><strong>${v.expires}</strong> ${v.notYou}</p>
<p style="margin:24px 0 0;padding-top:20px;border-top:1px solid #e4e4ea;font-size:13px;color:#5c5c69">${v.fallback}<br><a href="${v.link}" style="color:#b01030;word-break:break-all">${v.link}</a></p>
</td></tr>
<tr><td align="center" style="padding:20px 32px;${FONT};font-size:12px;line-height:1.6;color:#5c5c69">${v.automatic}<br><a href="${v.origin}" style="color:#5c5c69">${v.host}</a> · <a href="${v.privacy}" style="color:#5c5c69">${v.privacyLabel}</a></td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
