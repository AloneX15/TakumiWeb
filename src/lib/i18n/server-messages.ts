/**
 * English for the messages the server writes in Spanish (form errors, page errors). The server keeps one language
 * because the launcher API shows these same messages; the English pages translate them when they show them.
 * A message missing here is shown in Spanish. Each Spanish text must match the source code exactly
 * (server-messages.test.ts checks it). Safe for the browser.
 */
import type { Locale } from './core';

const EXACT: Record<string, string> = {
  // Sign-in and sign-up
  'Usuario o contraseña incorrectos.': 'Wrong username or password.',
  'Escribe tu usuario o correo y tu contraseña.': 'Enter your username or e-mail and your password.',
  'Demasiados intentos. Espera unos minutos y vuelve a probar.': 'Too many attempts. Wait a few minutes and try again.',
  'Debes aceptar las condiciones de uso.': 'You have to accept the terms of use.',
  'Las contraseñas no coinciden.': 'The passwords do not match.',
  'Ese nombre de usuario o correo ya está registrado.': 'That username or e-mail is already registered.',
  'No hemos podido crear la cuenta por un fallo nuestro. Vuelve a probar en unos minutos.':
    'We could not create the account because of a problem on our side. Try again in a few minutes.',
  'Este enlace no es válido o ha caducado.': 'This link is not valid or has expired.',
  'Ese nombre de usuario ya está en uso.': 'That username is already taken.',
  'Ya existe una cuenta con ese correo.': 'There is already an account with that e-mail.',
  'Nombre de usuario no válido. Entre 3 y 16 caracteres: letras, números o guion bajo.':
    'Invalid username. 3 to 16 characters: letters, numbers or underscore.',
  'Correo electrónico no válido.': 'Invalid e-mail address.',
  'La contraseña debe tener al menos 8 caracteres.': 'The password must be at least 8 characters long.',
  'La contraseña no puede tener más de 128 caracteres.': 'The password cannot be longer than 128 characters.',
  'La sesión ha caducado. Vuelve a iniciar sesión.': 'Your session has expired. Sign in again.',
  'No tienes permiso para ver esta página.': 'You do not have permission to see this page.',
  // Two-step verification
  'La verificación ha caducado. Vuelve a escribir tu contraseña.': 'The verification has expired. Enter your password again.',
  'Escribe el código.': 'Enter the code.',
  'El código no es correcto.': 'The code is not correct.',
  'El código no es correcto. Comprueba que la hora de tu móvil es automática y prueba con el siguiente.':
    'The code is not correct. Check that your phone sets its time automatically and try the next one.',
  'Verificación en dos pasos activada.': 'Two-step verification is on.',
  'Códigos nuevos generados. Los anteriores ya no sirven.': 'New codes generated. The previous ones no longer work.',
  'La contraseña no es correcta.': 'The password is not correct.',
  'Verificación en dos pasos desactivada.': 'Two-step verification is off.',
  // My account
  'La contraseña actual no es correcta.': 'The current password is not correct.',
  'Correo enviado. Abre el enlace para confirmarlo.': 'E-mail sent. Open the link to confirm it.',
  'Tu correo ya está confirmado.': 'Your e-mail is already confirmed.',
  'No hemos podido enviar el correo. Vuelve a probar en unos minutos.':
    'We could not send the e-mail. Try again in a few minutes.',
  'Correo actualizado.': 'E-mail updated.',
  'Las contraseñas nuevas no coinciden.': 'The new passwords do not match.',
  'Contraseña cambiada. Se han cerrado tus otras sesiones.': 'Password changed. Your other sessions have been signed out.',
  'Sesión cerrada.': 'Session signed out.',
  'Se han cerrado todas tus otras sesiones.': 'All your other sessions have been signed out.',
  'Escribe tu nombre de usuario exactamente para confirmar.': 'Type your username exactly to confirm.',
  'Eres el último administrador: nombra a otro antes de eliminar tu cuenta.':
    'You are the last administrator: appoint another one before deleting your account.',
  'Cuenta de Minecraft desvinculada.': 'Minecraft account unlinked.',
  // Skins
  'Inicia sesión para cambiar tu skin.': 'Sign in to change your skin.',
  'La imagen pesa demasiado (máximo 256 KB).': 'The image is too large (256 KB at most).',
  'La imagen tiene que ser un PNG.': 'The image has to be a PNG.',
  'El PNG está dañado.': 'The PNG is damaged.',
  'Archivo vacío.': 'Empty file.',
  'Una skin tiene que medir 64×64 píxeles (o 64×32, formato antiguo).':
    'A skin has to be 64×64 pixels (or 64×32, the old format).',
  'Una capa tiene que medir 64×32 píxeles o un múltiplo (128×64, 256×128 o 512×256).':
    'A cape has to be 64×32 pixels or a multiple (128×64, 256×128 or 512×256).',
  'Indica si subes una skin o una capa.': 'Say whether you are uploading a skin or a cape.',
  'Indica si quitas la skin o la capa.': 'Say whether you are removing the skin or the cape.',
  'El modelo tiene que ser «classic» o «slim».': 'The model has to be “classic” or “slim”.',
  // Invitations
  'Esta invitación no existe.': 'This invitation does not exist.',
  'Esta invitación ha sido revocada.': 'This invitation has been revoked.',
  'Esta invitación ha caducado.': 'This invitation has expired.',
  'Esta invitación ya se ha usado el máximo de veces.': 'This invitation has been used the maximum number of times.',
  'Invitación no válida.': 'Invalid invitation.',
  // Pages
  'No hemos encontrado esta noticia.': 'We could not find this post.',
  'No hemos encontrado esta guía.': 'We could not find this guide.',
  'Esta página de noticias no existe.': 'This news page does not exist.',
  'Esta versión no existe.': 'This version does not exist.',
  'Este archivo no existe para esta versión.': 'This file does not exist for this version.',
  'La petición es demasiado grande.': 'The request is too large.',
};

/** Messages with values. The Spanish side is a pattern; the English side gets its captures. */
const PATTERNS: [RegExp, (...captures: string[]) => string][] = [
  [/^Esta cuenta está suspendida\.(?: Motivo: ([\s\S]*))?$/, (reason) =>
    `This account is suspended.${reason ? ` Reason: ${reason}` : ''}`],
  [
    /^Eres el único propietario de (.+)\. Nombra a otro propietario en Miembros o elimina la instancia antes de borrar tu cuenta\.$/,
    (names) => `You are the only owner of ${names}. Make someone else an owner in Members or delete the instance before deleting your account.`,
  ],
];

export function translateServerMessage(message: string, locale: Locale): string {
  if (locale === 'es') return message;
  const exact = EXACT[message];
  if (exact) return exact;
  for (const [pattern, english] of PATTERNS) {
    const match = pattern.exec(message);
    if (match) return english(...match.slice(1));
  }
  return message;
}

/** For the test that keeps this file in step with the code. */
export const TRANSLATED_MESSAGES = Object.keys(EXACT);
