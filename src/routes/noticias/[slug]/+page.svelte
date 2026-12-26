<script lang="ts">
  import { page } from '$app/state';
  import DownloadCta from '$lib/components/DownloadCta.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import ShareLinks from '$lib/components/ShareLinks.svelte';
  import { i18n, localizePath } from '$lib/i18n';
  import { articleLd, breadcrumbLd } from '$lib/seo';

  let { data } = $props();
  const post = $derived(data.post);
  // Posts are written in Spanish: the Spanish page is the canonical one on every language.
  const path = $derived(localizePath(`/noticias/${post.slug}`, 'es'));
  const m = $derived(i18n.m.news);
</script>

<Seo
  title="{post.title} · Takumi Launcher"
  description={post.description}
  contentLocale="es"
  type="article"
  image={post.coverUrl}
  publishedAt={post.publishedAt}
  updatedAt={post.updatedAt}
  jsonLd={[
    articleLd(page.url.origin, {
      type: post.category === 'blog' ? 'BlogPosting' : 'NewsArticle',
      path,
      locale: 'es',
      title: post.title,
      description: post.description,
      image: post.coverUrl,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
      author: data.author,
    }),
    breadcrumbLd(page.url.origin, i18n.locale, [
      { name: i18n.m.nav.news, path: i18n.path('/noticias') },
      { name: post.title, path: page.url.pathname },
    ]),
  ]}
/>

<article class="container page">
  <a class="back small" href={i18n.path('/noticias')}>{m.back}</a>
  {#if m.onlyInSpanish}<p class="muted small notice">{m.onlyInSpanish}</p>{/if}
  <header>
    <div class="row">
      <span class="badge accent">{i18n.m.labels.category[post.category]}</span>
      <span class="muted small">
        <time datetime={post.publishedAt?.toISOString()}>{i18n.date(post.publishedAt)}</time>{#if data.author}&nbsp;· {m.by(data.author)}{/if}
      </span>
    </div>
    <h1 lang="es">{post.title}</h1>
    {#if post.excerpt}<p class="lead muted" lang="es">{post.excerpt}</p>{/if}
  </header>
  {#if post.coverUrl}<img class="cover" src={post.coverUrl} alt={post.title} fetchpriority="high" />{/if}
  <div class="prose" lang="es">
    {@html post.html}
  </div>
  <DownloadCta />
  <ShareLinks url={page.url.origin + path} title={post.title} />
</article>

<style>
  article {
    max-width: 780px;
  }

  .back {
    color: var(--muted);
  }

  .notice {
    margin-top: 12px;
  }

  header {
    margin: 18px 0 24px;
  }

  h1 {
    margin-top: 12px;
  }

  .lead {
    font-size: 18px;
    margin-top: 10px;
  }

  .cover {
    width: 100%;
    border-radius: var(--radius);
    margin-bottom: 28px;
    border: 1px solid var(--border);
  }
</style>
