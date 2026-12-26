<script lang="ts">
  import { enhance } from '$app/forms';
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { i18n } from '$lib/i18n';

  let { data, form } = $props();
  let busy = $state(false);
  const m = $derived(i18n.m.resetPassword);
</script>

<svelte:head>
  <title>{m.title}</title>
</svelte:head>

<AuthCard title={m.heading} subtitle={m.subtitle}>
  {#if data.problem}
    <div class="alert error">{i18n.server(data.problem)}</div>
    <p class="center"><a href={i18n.path('/recuperar')}>{m.askAgain}</a></p>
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
        <span>{m.password}</span>
        <input name="password" type="password" autocomplete="new-password" minlength="8" required />
      </label>
      <label class="field">
        <span>{m.confirm}</span>
        <input name="confirm" type="password" autocomplete="new-password" minlength="8" required />
      </label>
      <button class="primary wide" disabled={busy}>{busy ? m.submitting : m.submit}</button>
    </form>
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
