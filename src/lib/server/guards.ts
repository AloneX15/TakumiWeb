import { error, json, redirect, type RequestEvent } from '@sveltejs/kit';
import { localizePath } from '$lib/i18n/core';
import type { Role } from './db/schema';
import { hasRole, publicUser, validateSession } from './auth';

/** Where editors and admins without two-factor authentication are sent to turn it on. */
export const TWO_FACTOR_SETUP = '/cuenta/dos-pasos';

/**
 * Page/action guard: redirects to login when signed out, 403 when the role is too low. Editor and admin pages also
 * require two-factor authentication: without it the user is sent to set it up first.
 */
export function requireUser(event: Pick<RequestEvent, 'locals' | 'url'>, role: Role = 'user') {
  const user = event.locals.user;
  const { locale } = event.locals;
  if (!user) {
    redirect(303, `${localizePath('/login', locale)}?next=${encodeURIComponent(event.url.pathname + event.url.search)}`);
  }
  if (!hasRole(user, role)) error(403, 'No tienes permiso para ver esta página.');
  if (role !== 'user' && !event.locals.twoFactor) redirect(303, `${localizePath(TWO_FACTOR_SETUP, locale)}?obligatorio`);
  return user;
}

export function bearerToken(request: Request) {
  const header = request.headers.get('authorization') ?? '';
  return header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : null;
}

export const SESSION_EXPIRED = 'La sesión ha caducado. Vuelve a iniciar sesión.';

/** Resolve the launcher's Bearer token; null when missing, expired, revoked or the user is banned. */
export async function launcherUser(request: Request) {
  const token = bearerToken(request);
  const result = token ? await validateSession(token, 'launcher') : null;
  return result && publicUser(result.user);
}

/** JSON error body used by every API endpoint: `{ "error": "…" }`. */
export function apiError(status: number, message: string) {
  return json({ error: message }, { status });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  } catch {
    return {};
  }
}

export const str = (value: unknown) => (typeof value === 'string' ? value : '');

export function clientKey(event: Pick<RequestEvent, 'getClientAddress'>) {
  try {
    return event.getClientAddress();
  } catch {
    return 'unknown';
  }
}

export { safeNext } from './redirect';
