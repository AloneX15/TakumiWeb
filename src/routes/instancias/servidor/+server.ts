import { dev } from '$app/environment';
import { json } from '@sveltejs/kit';
import { apiError } from '$lib/server/guards';
import { atLeast, canCreateInstances, instanceAccess } from '$lib/server/instances/access';
import { gateConnection } from '$lib/server/instances/gate';
import { RATE_LIMIT_MESSAGE, RateLimiter } from '$lib/server/rate-limit';
import { checkServer } from '$lib/server/server-check';
import type { RequestHandler } from './$types';

/** The form checks as the organizer types; this is plenty and keeps the site from being used to scan servers. */
const checkLimiter = new RateLimiter(30, 60 * 1000);

/**
 * GET /instancias/servidor?address=host[:port][&instance=<id>]
 * -> { server: { online, … } | { online: false, error }, gate: GateConnection | null }
 * For people who can create instances, or manage the given one. `gate` (whether the event server's Takumi Gate is
 * talking to the website) needs the instance.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return apiError(401, 'Inicia sesión.');
  const instanceId = url.searchParams.get('instance');
  const access = instanceId ? await instanceAccess(user, instanceId, locals.twoFactor) : null;
  const manager = !!access && atLeast(access.role, 'manager');
  // Creating instances is an editor power, so it needs 2FA like the rest of them.
  if (!manager && !(canCreateInstances(user) && locals.twoFactor)) return apiError(403, 'No puedes comprobar servidores.');
  if (!checkLimiter.take(user.id)) return apiError(429, RATE_LIMIT_MESSAGE);

  const address = (url.searchParams.get('address') ?? '').trim();
  const server = address
    ? await checkServer(address, { allowPrivate: dev })
    : ({ online: false, error: 'Escribe la dirección del servidor.' } as const);
  return json(
    { server, gate: manager && access ? gateConnection(access.instance) : null },
    { headers: { 'cache-control': 'no-store' } },
  );
};
