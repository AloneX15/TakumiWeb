<script lang="ts">
  import { page } from '$app/state';
  import GuideCard from '$lib/components/GuideCard.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { i18n } from '$lib/i18n';
  import { articleLd, breadcrumbLd } from '$lib/seo';

  let { data } = $props();
  const guide = $derived(data.guide);
  const path = $derived(guide.href);
  const m = $derived(i18n.m.guides);
</script>

<Seo
  title="{guide.title} · Takumi"
  description={guide.description}
  paths={guide.paths}
  type="article"
  publishedAt={guide.publishedAt}
  updatedAt={guide.updatedAt}
  jsonLd={[
    articleLd(page.url.origin, { type: 'TechArticle', path, locale: i18n.locale, ...guide }),
    breadcrumbLd(page.url.origin, i18n.locale, [
      { name: i18n.m.nav.guides, path: i18n.path('/guias') },
      { name: guide.title, path },
    ]),
  ]}
/>

<div class="container page">
  <article>
    <a class="back small" href={i18n.path('/guias')}>{m.back}</a>
    <header>
      <h1>{guide.title}</h1>
      <p class="muted small">
        {m.updatedOn} <time datetime={guide.updatedAt.toISOString()}>{i18n.date(guide.updatedAt)}</time>
      </p>
    </header>
    <div class="prose">
      {@html guide.html}
    </div>
    <div class="card cta">
      <p><strong>Takumi Launcher</strong> {m.cta}</p>
      <a class="btn primary" href={i18n.path('/descargas')}>{m.ctaButton}</a>
    </div>
  </article>

  <section>
    <h2>{m.more}</h2>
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
