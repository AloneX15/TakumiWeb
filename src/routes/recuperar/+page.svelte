<script lang="ts">
  import { enhance } from '$app/forms';
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { i18n } from '$lib/i18n';

  let { data, form } = $props();
  let busy = $state(false);
  const m = $derived(i18n.m.forgot);
</script>

<svelte:head>
  <title>{m.title}</title>
</svelte:head>

<AuthCard title={m.heading} subtitle={m.subtitle}>
  {#if !data.enabled}
    <div class="alert error">{m.unavailable}</div>
  {:else if form && 'sent' in form}
    <div class="alert success">{m.sent}</div>
  {:else}
    <form
      method="POST"
      class="stack"
      use:enhance={() => {
        busy = true;
        return async ({ update }) => {
          await update({ reset: false });
          busy = false;
        };
      }}
    >
      {#if form?.error}<div class="alert error">{i18n.server(form.error)}</div>{/if}
      <label class="field">
        <span>{m.email}</span>
        <input name="email" type="email" value={form?.email ?? ''} autocomplete="email" required />
      </label>
      <button class="primary wide" disabled={busy}>{busy ? m.submitting : m.submit}</button>
    </form>
  {/if}
  <p class="center"><a href={i18n.path('/login')}>{m.backToLogin}</a></p>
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
