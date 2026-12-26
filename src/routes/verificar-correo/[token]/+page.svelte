<script lang="ts">
  import { enhance } from '$app/forms';
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { i18n } from '$lib/i18n';

  let { data, form } = $props();
  let busy = $state(false);
  const m = $derived(i18n.m.verifyEmail);
  // Once confirmed the link is used up, so the page's own check no longer matters.
  const confirmed = $derived(!!form && 'confirmed' in form);
</script>

<svelte:head>
  <title>{m.title}</title>
</svelte:head>

<AuthCard title={m.heading} subtitle={m.subtitle}>
  {#if confirmed}
    <div class="alert success">{m.done}</div>
  {:else if data.problem}
    <div class="alert error">{i18n.server(data.problem)}</div>
  {:else}
    <form
      method="POST"
      class="stack"
      use:enhance={() => {
        busy = true;
        return async ({ update }) => {
          await update();
          busy = false;
        };
      }}
    >
      {#if form && 'error' in form && form.error}<div class="alert error">{i18n.server(form.error)}</div>{/if}
      <button class="primary wide" disabled={busy}>{busy ? m.submitting : m.submit}</button>
    </form>
  {/if}
  {#if confirmed || data.problem}
    <p class="center"><a href={i18n.path('/cuenta')}>{m.goToAccount}</a></p>
  {/if}
</AuthCard>

<style>
  .wide {
    width: 100%;
    padding: 11px;
  }

  .center {
    text-align: center;
    margin-top: 20px;
  }
</style>
