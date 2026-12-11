import type { Reroute } from '@sveltejs/kit';
import { routePath } from '$lib/i18n/core';

/**
 * `/en/…` is the English version of the same page (src/lib/i18n/core.ts); the URL in the browser does not change.
 * Paths with no English version keep their `/en` path, which matches no route: a normal 404.
 */
export const reroute: Reroute = ({ url }) => routePath(url.pathname) ?? url.pathname;
