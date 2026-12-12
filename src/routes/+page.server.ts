import { releaseDownloads } from '$lib/downloads';
import { latestRelease, listPublishedPosts } from '$lib/server/content';
import { GUIDES, guideSummary } from '$lib/server/guides';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const [release, news] = await Promise.all([latestRelease(), listPublishedPosts({ limit: 3 })]);
  return {
    release: release && { version: release.version, publishedAt: release.publishedAt, downloads: releaseDownloads(release) },
    posts: news.posts,
    guides: GUIDES.map((guide) => guideSummary(guide, locals.locale)),
  };
};
