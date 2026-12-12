<script lang="ts">
  import { page } from '$app/state';
  import Seo from '$lib/components/Seo.svelte';
  import { i18n } from '$lib/i18n';
  import { breadcrumbLd } from '$lib/seo';

  let { data } = $props();
</script>

<Seo
  title="{data.title} · Takumi Launcher"
  description={data.description}
  jsonLd={[breadcrumbLd(page.url.origin, i18n.locale, [{ name: data.title, path: page.url.pathname }])]}
/>

<div class="container page">
  <article>
    <header>
      <h1>{data.title}</h1>
      <p class="muted small">
        {i18n.m.legal.updatedOn} <time datetime={data.updatedAt.toISOString()}>{i18n.date(data.updatedAt)}</time>
      </p>
    </header>
    <div class="prose">
      {@html data.html}
    </div>
  </article>
</div>

<style>
  article {
    max-width: 740px;
    margin: 0 auto;
  }

  header {
    margin-bottom: 24px;
  }

  header p {
    margin-top: 8px;
  }
</style>
