<script lang="ts">
  import { page } from '$app/state';
  import GuideCard from '$lib/components/GuideCard.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { i18n } from '$lib/i18n';
  import { breadcrumbLd } from '$lib/seo';

  let { data } = $props();
  const m = $derived(i18n.m.guides);
</script>

<Seo
  title={m.title}
  description={m.description}
  jsonLd={[breadcrumbLd(page.url.origin, i18n.locale, [{ name: i18n.m.nav.guides, path: i18n.path('/guias') }])]}
/>

<div class="container page">
  <div class="page-head">
    <h1>{m.heading}</h1>
    <p class="muted">{m.intro}</p>
  </div>
  <div class="guides">
    {#each data.guides as guide (guide.slug)}
      <GuideCard {guide} />
    {/each}
  </div>
</div>

<style>
  .guides {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 18px;
  }
</style>
