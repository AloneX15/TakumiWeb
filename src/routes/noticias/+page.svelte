<script lang="ts">
  import PostCard from '$lib/components/PostCard.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { page } from '$app/state';
  import { CATEGORY_LABELS } from '$lib/format';
  import { breadcrumbLd } from '$lib/seo';

  let { data } = $props();

  const FILTERS = [
    { value: null, label: 'Todo' },
    ...Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
  ];

  const HEADINGS = {
    news: 'Noticias de Takumi Launcher',
    update: 'Actualizaciones de Takumi Launcher',
    blog: 'Blog de Takumi Launcher',
  } as const;
  const DESCRIPTIONS = {
    news: 'Noticias de Takumi Launcher: anuncios, eventos y novedades del launcher de Minecraft de TakumiStudios.',
    update: 'Qué cambia en cada versión de Takumi Launcher: funciones nuevas, mejoras y errores corregidos.',
    blog: 'Artículos del equipo de Takumi sobre Minecraft, mods y el desarrollo de Takumi Launcher.',
  } as const;
  const description = $derived(
    (data.category
      ? DESCRIPTIONS[data.category]
      : 'Novedades de Takumi Launcher: versiones nuevas, cambios del launcher de Minecraft y artículos del equipo de Takumi.') +
      (data.page > 1 ? ` Página ${data.page} de ${data.pages}.` : ''),
  );
  const heading = $derived(data.category ? HEADINGS[data.category] : 'Noticias y novedades');
  const title = $derived(
    [data.category ? heading : 'Noticias y novedades de Takumi Launcher', data.page > 1 && `Página ${data.page}`]
      .filter(Boolean)
      .join(' · '),
  );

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
  jsonLd={[breadcrumbLd(page.url.origin, [{ name: 'Noticias', path: '/noticias' }])]}
/>

<div class="container page">
  <div class="page-head">
    <h1>{heading}</h1>
    <p class="muted">Novedades, actualizaciones del launcher y artículos del equipo de Takumi.</p>
  </div>

  <div class="row filters">
    {#each FILTERS as filter}
      <a class="btn" class:primary={data.category === filter.value} href={href(filter.value)}>{filter.label}</a>
    {/each}
  </div>

  {#if data.posts.length}
    <div class="posts">
      {#each data.posts as post (post.id)}
        <PostCard {post} />
      {/each}
    </div>
  {:else}
    <div class="card empty">No hay publicaciones en esta sección todavía.</div>
  {/if}

  {#if data.pages > 1}
    <div class="row pager">
      {#if data.page > 1}<a class="btn" href={href(data.category, data.page - 1)}>← Anteriores</a>{/if}
      <span class="spacer"></span>
      <span class="muted small">Página {data.page} de {data.pages}</span>
      <span class="spacer"></span>
      {#if data.page < data.pages}<a class="btn" href={href(data.category, data.page + 1)}>Siguientes →</a>{/if}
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
