<script lang="ts">
  import { page } from '$app/state';
  import GuideCard from '$lib/components/GuideCard.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { formatDate } from '$lib/format';
  import { articleLd, breadcrumbLd } from '$lib/seo';

  let { data } = $props();
  const guide = $derived(data.guide);
  const path = $derived(`/guias/${guide.slug}`);
</script>

<Seo
  title="{guide.title} · Takumi"
  description={guide.description}
  {path}
  type="article"
  publishedAt={guide.publishedAt}
  updatedAt={guide.updatedAt}
  jsonLd={[
    articleLd(page.url.origin, { type: 'TechArticle', path, ...guide }),
    breadcrumbLd(page.url.origin, [
      { name: 'Guías', path: '/guias' },
      { name: guide.title, path },
    ]),
  ]}
/>

<div class="container page">
  <article>
    <a class="back small" href="/guias">← Todas las guías</a>
    <header>
      <h1>{guide.title}</h1>
      <p class="muted small">
        Actualizada el <time datetime={guide.updatedAt.toISOString()}>{formatDate(guide.updatedAt)}</time>
      </p>
    </header>
    <div class="prose">
      {@html guide.html}
    </div>
    <div class="card cta">
      <p><strong>Takumi Launcher</strong> es gratis y funciona en Windows, macOS y Linux.</p>
      <a class="btn primary" href="/descargas">Descargar Takumi Launcher</a>
    </div>
  </article>

  <section>
    <h2>Más guías</h2>
    <div class="guides">
      {#each data.others as other (other.slug)}
        <GuideCard guide={other} />
      {/each}
    </div>
  </section>
</div>

<style>
  article {
    max-width: 740px;
    margin: 0 auto;
  }

  .back {
    color: var(--muted);
  }

  header {
    margin: 18px 0 24px;
  }

  header p {
    margin-top: 8px;
  }

  .cta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-top: 36px;
  }

  section {
    margin-top: 48px;
  }

  .guides {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 16px;
    margin-top: 16px;
  }
</style>
