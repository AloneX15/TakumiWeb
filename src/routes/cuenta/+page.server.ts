import { fail, redirect } from '@sveltejs/kit';
import { and, desc, eq, ne } from 'drizzle-orm';
import { requestAccountDeletion, soleOwnedInstances } from '$lib/server/account-deletion';
import { deleteSessionById, hashPassword, verifyPassword } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sessions, users } from '$lib/server/db/schema';
import { requireUser } from '$lib/server/guards';
import { clearSessionCookie } from '$lib/server/session-cookie';
import { getSkin, linkedAccounts, unlinkMinecraftAccount } from '$lib/server/skins';
import { findConflict } from '$lib/server/users';
import { checkEmail, checkPassword, normalizeEmail } from '$lib/validation';
import { localizePath } from '$lib/i18n/core';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const user = requireUser(event);
  const [profile] = await db
    .select({ createdAt: users.createdAt, lastLoginAt: users.lastLoginAt })
    .from(users)
    .where(eq(users.id, user.id));
  const list = await db
    .select({
      id: sessions.id,
      kind: sessions.kind,
      label: sessions.label,
      createdAt: sessions.createdAt,
      lastUsedAt: sessions.lastUsedAt,
    })
    .from(sessions)
    .where(eq(sessions.userId, user.id))
    .orderBy(desc(sessions.lastUsedAt));
  return {
    profile,
    owned: await soleOwnedInstances(user.id),
    skin: await getSkin(user.id),
    minecraftAccounts: await linkedAccounts(user.id),
    sessions: list.map((s) => ({ ...s, current: s.id === event.locals.sessionId })),
    welcome: event.url.searchParams.has('bienvenida'),
    twoFactor: event.locals.twoFactor,
  };
};

async function checkCurrentPassword(userId: string, password: string) {
  const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId));
  return !!row && (await verifyPassword(row.hash, password));
}

export const actions: Actions = {
  email: async (event) => {
    const user = requireUser(event);
    const form = await event.request.formData();
    const email = normalizeEmail(String(form.get('email') ?? ''));
    const problem = checkEmail(email);
    if (problem) return fail(400, { action: 'email', error: problem });
    if (!(await checkCurrentPassword(user.id, String(form.get('password') ?? '')))) {
      return fail(400, { action: 'email', error: 'La contraseña actual no es correcta.' });
    }
    const conflict = await findConflict(user.username, email, user.id);
    if (conflict) return fail(400, { action: 'email', error: conflict });
    await db.update(users).set({ email }).where(eq(users.id, user.id));
    return { action: 'email', success: 'Correo actualizado.' };
  },

  password: async (event) => {
    const user = requireUser(event);
    const form = await event.request.formData();
    const next = String(form.get('new') ?? '');
    if (next !== String(form.get('confirm') ?? '')) {
      return fail(400, { action: 'password', error: 'Las contraseñas nuevas no coinciden.' });
    }
    const problem = checkPassword(next);
    if (problem) return fail(400, { action: 'password', error: problem });
    if (!(await checkCurrentPassword(user.id, String(form.get('current') ?? '')))) {
      return fail(400, { action: 'password', error: 'La contraseña actual no es correcta.' });
    }
    await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, user.id));
    // Sign out everywhere else (launchers included) after a password change.
    if (event.locals.sessionId) {
      await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.id, event.locals.sessionId)));
    }
    return { action: 'password', success: 'Contraseña cambiada. Se han cerrado tus otras sesiones.' };
  },

  revoke: async (event) => {
    const user = requireUser(event);
    const id = String((await event.request.formData()).get('id') ?? '');
    if (id && id !== event.locals.sessionId) await deleteSessionById(user.id, id);
    return { action: 'sessions', success: 'Sesión cerrada.' };
  },

  deleteAccount: async (event) => {
    const user = requireUser(event);
    const form = await event.request.formData();
    if (String(form.get('confirm') ?? '').trim().toLowerCase() !== user.username.toLowerCase()) {
      return fail(400, { action: 'delete', error: 'Escribe tu nombre de usuario exactamente para confirmar.' });
    }
    if (!(await checkCurrentPassword(user.id, String(form.get('password') ?? '')))) {
      return fail(400, { action: 'delete', error: 'La contraseña no es correcta.' });
    }
    const result = await requestAccountDeletion(user);
    if (!result.ok) return fail(400, { action: 'delete', error: result.error });
    clearSessionCookie(event);
    redirect(303, `${localizePath('/cuenta/eliminada', event.locals.locale)}?hasta=${encodeURIComponent(result.deadline.toISOString())}`);
  },

  unlinkMinecraft: async (event) => {
    const user = requireUser(event);
    const uuid = String((await event.request.formData()).get('uuid') ?? '');
    if (uuid) await unlinkMinecraftAccount(user.id, uuid);
    return { action: 'skin', success: 'Cuenta de Minecraft desvinculada.' };
  },

  revokeOthers: async (event) => {
    const user = requireUser(event);
    if (event.locals.sessionId) {
      await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.id, event.locals.sessionId)));
    }
    return { action: 'sessions', success: 'Se han cerrado todas tus otras sesiones.' };
  },
};
