<script lang="ts">
  import { page } from '$app/state';
  import Logo from '$lib/components/Logo.svelte';
  import { i18n } from '$lib/i18n';

  const m = $derived(i18n.m.error);
</script>

<svelte:head>
  <title>{page.status} · Takumi Launcher</title>
</svelte:head>

<div class="container page error">
  <Logo size={80} />
  <h1>{page.status === 404 ? m.notFound : m.error(page.status)}</h1>
  <p class="muted">
    {#if page.status === 404 && (!page.error?.message || page.error.message === 'Not Found')}
      {m.notFoundText}
    {:else if page.status >= 500}
      {m.serverError}
    {:else}
      {i18n.server(page.error?.message ?? '')}
    {/if}
  </p>
  <a class="btn primary" href={i18n.path('/')}>{m.home}</a>
</div>

<style>
  .error {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 14px;
    padding-top: 80px;
  }
</style>
