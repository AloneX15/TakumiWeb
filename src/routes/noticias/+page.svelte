<script lang="ts">
  import PostCard from '$lib/components/PostCard.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { page } from '$app/state';
  import { CATEGORY_LABELS } from '$lib/format';
  import { i18n } from '$lib/i18n';
  import { breadcrumbLd } from '$lib/seo';

  const CATEGORIES = Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[];

  let { data } = $props();

  const m = $derived(i18n.m.news);
  const filters = $derived([
    { value: null, label: m.all },
    ...CATEGORIES.map((value) => ({ value, label: i18n.m.labels.category[value] })),
  ]);
  const description = $derived(
    (data.category ? m.categoryDescription[data.category] : m.description) +
      (data.page > 1 ? ` ${m.pageOf(data.page, data.pages)}.` : ''),
  );
  const heading = $derived(data.category ? m.categoryHeading[data.category] : m.heading);
  const title = $derived(
    [data.category ? heading : m.title, data.page > 1 && m.page(data.page)].filter(Boolean).join(' · '),
  );

  /** Without language prefix (the Seo path); links go through `i18n.path`. */
  function href(category: string | null, page = 1) {
    const params = new URLSearchParams();
    if (category) params.set('categoria', category);
    if (page > 1) params.set('pagina', String(page));
    const query = params.toString();
    return query ? `/noticias?${query}` : '/noticias';
  }
</script>

<Seo
  {title}
  {description}
  path={href(data.category, data.page)}
  noindex={!data.posts.length}
  jsonLd={[breadcrumbLd(page.url.origin, i18n.locale, [{ name: i18n.m.nav.news, path: i18n.path('/noticias') }])]}
/>

<div class="container page">
  <div class="page-head">
    <h1>{heading}</h1>
    <p class="muted">{m.intro}</p>
    {#if m.onlyInSpanish}<p class="muted small">{m.onlyInSpanish}</p>{/if}
  </div>

  <div class="row filters">
    {#each filters as filter}
      <a class="btn" class:primary={data.category === filter.value} href={i18n.path(href(filter.value))}>{filter.label}</a>
    {/each}
  </div>

  {#if data.posts.length}
    <div class="posts">
      {#each data.posts as post (post.id)}
        <PostCard {post} />
      {/each}
    </div>
  {:else}
    <div class="card empty">{m.empty}</div>
  {/if}

  {#if data.pages > 1}
    <div class="row pager">
      {#if data.page > 1}<a class="btn" href={i18n.path(href(data.category, data.page - 1))}>{m.previous}</a>{/if}
      <span class="spacer"></span>
      <span class="muted small">{m.pageOf(data.page, data.pages)}</span>
      <span class="spacer"></span>
      {#if data.page < data.pages}<a class="btn" href={i18n.path(href(data.category, data.page + 1))}>{m.next}</a>{/if}
    </div>
  {/if}
</div>

<style>
  .filters {
    margin-bottom: 24px;
  }

  .posts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 18px;
  }

  .pager {
    margin-top: 32px;
  }
</style>
