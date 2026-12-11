<script lang="ts">
  import { page } from '$app/state';
  import GuideCard from '$lib/components/GuideCard.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { breadcrumbLd } from '$lib/seo';

  let { data } = $props();
</script>

<Seo
  title="Guías de Minecraft: mods, modpacks y rendimiento · Takumi"
  description="Guías de Minecraft Java en español: instalar mods y modpacks, elegir entre Fabric, Forge, NeoForge y Quilt, y mejorar los FPS."
  jsonLd={[breadcrumbLd(page.url.origin, [{ name: 'Guías', path: '/guias' }])]}
/>

<div class="container page">
  <div class="page-head">
    <h1>Guías de Minecraft</h1>
    <p class="muted">Mods, modpacks y rendimiento en Minecraft: Java Edition, explicados paso a paso.</p>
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
