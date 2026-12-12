import { error, type Handle, type RequestEvent, type ServerInit } from '@sveltejs/kit';
import { publicUser, validateSession } from '$lib/server/auth';
import { bootstrap } from '$lib/server/bootstrap';
import { closeDatabase } from '$lib/server/db';
import { clearSessionCookie, readSessionCookie, writeSessionCookie } from '$lib/server/session-cookie';
import { localeFromPath } from '$lib/i18n/core';
import { INDEXABLE_ROUTES } from '$lib/seo';

export const init: ServerInit = async () => {
  await bootstrap();
  // adapter-node emits this on SIGTERM/SIGINT once the HTTP server has stopped taking connections and the
  // requests in flight have finished (or SHUTDOWN_TIMEOUT has passed).
  (process as NodeJS.EventEmitter).once('sveltekit:shutdown', () => {
    closeDatabase().catch((error) => console.error('[takumi] Error al cerrar la conexión con PostgreSQL:', error));
  });
};

/**
 * BODY_SIZE_LIMIT has to allow the largest file upload (600 MB), and it applies to every request. Everything else
 * reads its whole body into memory (forms, JSON), so it gets a much smaller limit here: otherwise one large POST
 * to any form could use up the container's memory.
 */
const BODY_LIMIT = 8 * 1024 * 1024;
/** Routes that stream their body straight to disk and check its size themselves. */
const STREAMED_UPLOADS = new Set(['/instancias/[id]/archivos/subir']);

function limitBody(event: RequestEvent): Response | null {
  const { request } = event;
  if (!request.body || STREAMED_UPLOADS.has(event.route.id ?? '')) return null;
  const length = request.headers.get('content-length');
  if (length !== null) return Number(length) > BODY_LIMIT ? tooLarge() : null;
  // No Content-Length (chunked): count the bytes as they are read. adapter-node already stops the body at
  // Content-Length when there is one.
  let size = 0;
  const limited = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        // An HttpError, so SvelteKit answers 413 when the route reads the body instead of logging a 500.
        if (size > BODY_LIMIT) controller.error(httpError(413, TOO_LARGE));
        else controller.enqueue(chunk);
      },
    }),
  );
  event.request = new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: limited,
    signal: request.signal,
    // @ts-expect-error Node's fetch needs `duplex` for streamed bodies; the DOM typings do not know it.
    duplex: 'half',
  });
  return null;
}

const TOO_LARGE = 'La petición es demasiado grande.';

function tooLarge() {
  return new Response(TOO_LARGE, { status: 413, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

/** SvelteKit only exposes HttpError through error(), which throws it. */
function httpError(status: number, message: string): unknown {
  try {
    error(status, message);
  } catch (thrown) {
    return thrown;
  }
}

/** Files for search engines and feed readers: the same for everyone, and shared caches may keep them. */
const PUBLIC_FILES = new Set(['/robots.txt', '/sitemap.xml', '/noticias/rss.xml']);

const YEAR = 365 * 24 * 60 * 60;
/** Nothing on the website uses these browser features. */
const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()';

export const handle: Handle = async ({ event, resolve }) => {
  const rejected = limitBody(event);
  if (rejected) return rejected;

  const route = event.route.id ?? '';
  const api = route.startsWith('/api/');
  const token = readSessionCookie(event);
  event.locals.user = null;
  event.locals.sessionId = null;
  event.locals.twoFactor = false;
  event.locals.locale = localeFromPath(event.url.pathname);

  if (token) {
    // Never write the session cookie on a response a shared cache could store and hand to somebody else.
    const writable = !api && !PUBLIC_FILES.has(route);
    const result = await validateSession(token, 'web');
    if (result) {
      event.locals.user = publicUser(result.user);
      event.locals.sessionId = result.session.id;
      event.locals.twoFactor = !!result.user.totpEnabledAt;
      // Keep the cookie in step with a renewed session.
      if (writable) writeSessionCookie(event, token, result.session.expiresAt);
    } else if (writable) {
      clearSessionCookie(event);
    }
  }

  const response = await resolve(event, {
    transformPageChunk: ({ html }) => html.replace('%lang%', event.locals.locale),
  });
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  // This host only: the domain may have other sites under it.
  if (event.url.protocol === 'https:') response.headers.set('Strict-Transport-Security', `max-age=${YEAR}`);
  // Pages of a signed-in user carry their data.
  if (event.locals.user && !api && !response.headers.has('cache-control')) {
    response.headers.set('Cache-Control', 'private, no-cache');
  }
  // Search engines only index the pages listed in INDEXABLE_ROUTES (robots.txt already keeps them off the API).
  if (!INDEXABLE_ROUTES.has(route) && !api) response.headers.set('X-Robots-Tag', 'noindex');
  return response;
};
