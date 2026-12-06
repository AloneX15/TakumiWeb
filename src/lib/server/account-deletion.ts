/**
 * Self-service account deletion with a grace period.
 *
 * Asking to delete locks the account at once (signed out everywhere, cannot sign in, launcher and
 * Takumi Gate reject it) and it is erased `DELETION_GRACE_DAYS` later by the periodic purge. Until
 * then only support (an administrator) can restore it, from /admin/usuarios/:id.
 */
import { and, eq, isNotNull, lt, sql } from 'drizzle-orm';
import { DELETION_GRACE_DAYS, deletionCutoff, deletionDeadline } from '$lib/account-deletion';
import { deleteUserSessions } from './auth';
import { db } from './db';
import { instanceMembers, instanceTickets, privateInstances, users } from './db/schema';
import { guardLastAdmin } from './users';

type OwnedInstance = { id: string; name: string; members: number };

/**
 * Instances where the user is the only owner. Those shared with other people block the deletion
 * (the event would be left without anyone in charge); the rest are erased with the account.
 */
export async function soleOwnedInstances(userId: string): Promise<{ shared: OwnedInstance[]; solo: OwnedInstance[] }> {
  const rows = await db
    .select({
      id: privateInstances.id,
      name: privateInstances.name,
      owners: sql<number>`(select count(*)::int from ${instanceMembers} m where m.instance_id = ${privateInstances.id} and m.role = 'owner')`,
      members: sql<number>`(select count(*)::int from ${instanceMembers} m where m.instance_id = ${privateInstances.id})`,
    })
    .from(instanceMembers)
    .innerJoin(privateInstances, eq(privateInstances.id, instanceMembers.instanceId))
    .where(and(eq(instanceMembers.userId, userId), eq(instanceMembers.role, 'owner')));
  const sole = rows
    .filter((row) => Number(row.owners) <= 1)
    .map(({ id, name, members }) => ({ id, name, members: Number(members) }));
  return {
    shared: sole.filter((i) => i.members > 1),
    solo: sole.filter((i) => i.members <= 1),
  };
}

type Result = { ok: true; deadline: Date } | { ok: false; error: string };

export async function requestAccountDeletion(user: { id: string; role: string }): Promise<Result> {
  const { shared } = await soleOwnedInstances(user.id);
  if (shared.length) {
    const names = shared.map((i) => `«${i.name}»`).join(', ');
    return {
      ok: false,
      error: `Eres el único propietario de ${names}. Nombra a otro propietario en Miembros o elimina la instancia antes de borrar tu cuenta.`,
    };
  }
  const requestedAt = new Date();
  const done = await guardLastAdmin(user.id, user.role === 'admin', (tx) =>
    tx.update(users).set({ deletionRequestedAt: requestedAt }).where(eq(users.id, user.id)),
  );
  if (!done)
    return {
      ok: false,
      error: 'Eres el último administrador: nombra a otro antes de eliminar tu cuenta.',
    };
  // Locked out at once: web, every launcher and every event server.
  await deleteUserSessions(user.id);
  await db.delete(instanceTickets).where(eq(instanceTickets.userId, user.id));
  return { ok: true, deadline: deletionDeadline(requestedAt) };
}

/** Support: cancel a pending deletion. */
export async function restoreAccount(userId: string) {
  await db.update(users).set({ deletionRequestedAt: null }).where(eq(users.id, userId));
}

/** Erase the accounts whose grace period is over, with the instances only they were in. */
export async function purgeDeletedAccounts(now = new Date()) {
  const due = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(and(isNotNull(users.deletionRequestedAt), lt(users.deletionRequestedAt, deletionCutoff(now))));
  for (const user of due) {
    const { solo } = await soleOwnedInstances(user.id);
    await db.transaction(async (tx) => {
      for (const instance of solo) await tx.delete(privateInstances).where(eq(privateInstances.id, instance.id));
      // Sessions, memberships and tickets cascade; posts and audit rows keep a null author.
      await tx.delete(users).where(eq(users.id, user.id));
    });
    console.info(`[takumi] Cuenta "${user.username}" eliminada (${DELETION_GRACE_DAYS} días tras la solicitud).`);
  }
  return due.length;
}
