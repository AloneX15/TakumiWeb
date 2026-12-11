import { releaseDownloads } from '$lib/downloads';
import { latestRelease, listPublishedPosts } from '$lib/server/content';
import { GUIDES, guideSummary } from '$lib/server/guides';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const [release, news] = await Promise.all([latestRelease(), listPublishedPosts({ limit: 3 })]);
  return {
    release: release && { version: release.version, publishedAt: release.publishedAt, downloads: releaseDownloads(release) },
    posts: news.posts,
    guides: GUIDES.map(guideSummary),
  };
};
