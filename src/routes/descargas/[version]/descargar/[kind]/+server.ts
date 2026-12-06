import { error, redirect } from '@sveltejs/kit';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { MAIN_KIND } from '$lib/downloads';
import { db } from '$lib/server/db';
import { releaseAssets, releases } from '$lib/server/db/schema';
import type { RequestHandler } from './$types';

/**
 * GET /descargas/<version>/descargar/<kind>: one of the release's files for other platforms (dmg, appimage, deb…).
 * Counts the download on the file and on the release, and sends the browser to it (GitHub Releases).
 */
export const GET: RequestHandler = async ({ params }) => {
  if (params.kind === MAIN_KIND) redirect(308, `/descargas/${encodeURIComponent(params.version)}/descargar`);
  const [release] = await db
    .select({ id: releases.id })
    .from(releases)
    .where(and(eq(releases.version, params.version), isNotNull(releases.publishedAt)))
    .limit(1);
  if (!release) error(404, 'Esta versión no existe.');
  const [asset] = await db
    .update(releaseAssets)
    .set({ downloads: sql`${releaseAssets.downloads} + 1` })
    .where(and(eq(releaseAssets.releaseId, release.id), eq(releaseAssets.kind, params.kind)))
    .returning({ url: releaseAssets.downloadUrl });
  if (!asset) error(404, 'Este archivo no existe para esta versión.');
  // The release total feeds the admin dashboard's download count.
  await db.update(releases).set({ downloads: sql`${releases.downloads} + 1` }).where(eq(releases.id, release.id));
  redirect(302, asset.url);
};
