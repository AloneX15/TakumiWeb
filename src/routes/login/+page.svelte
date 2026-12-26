<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import Seo from '$lib/components/Seo.svelte';
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { i18n } from '$lib/i18n';

  let { data, form } = $props();
  let busy = $state(false);
  const registerHref = $derived(i18n.path(`/registro${page.url.search}`));
  const m = $derived(i18n.m.login);
</script>

<Seo
  title={m.title}
  description={m.description}
/>

<AuthCard title={m.heading} subtitle={m.subtitle}>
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
    {#if form?.error}
      <div class="alert error">{i18n.server(form.error)}</div>
    {:else if data.passwordReset}
      <div class="alert success">{m.passwordReset}</div>
    {/if}
    <label class="field">
      <span>{m.user}</span>
      <input name="login" value={form?.login ?? ''} autocomplete="username" required />
    </label>
    <label class="field">
      <span>{m.password}</span>
      <input name="password" type="password" autocomplete="current-password" required />
    </label>
    <button class="primary wide" disabled={busy}>{busy ? m.submitting : m.submit}</button>
  </form>
  {#if data.canReset}<p class="center"><a href={i18n.path('/recuperar')}>{m.forgot}</a></p>{/if}
  <p class="muted center">{m.noAccount} <a href={registerHref}>{m.register}</a></p>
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
