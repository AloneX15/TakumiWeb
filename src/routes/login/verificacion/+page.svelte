<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { i18n } from '$lib/i18n';

  let { form } = $props();
  let busy = $state(false);
  let recovery = $state(false);
  const loginHref = $derived(i18n.path(`/login${page.url.search}`));
  const m = $derived(i18n.m.verify);
</script>

<svelte:head>
  <title>{m.title}</title>
</svelte:head>

<AuthCard
  title={m.heading}
  subtitle={recovery ? m.recoveryIntro : m.codeIntro}
>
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
    {#if form?.error}
      <div class="alert error">
        {i18n.server(form.error)}
        {#if 'expired' in form && form.expired}<a href={loginHref}>{m.backToLogin}</a>{/if}
      </div>
    {/if}
    <label class="field">
      <span>{recovery ? m.recoveryCode : m.code}</span>
      {#if recovery}
        <input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="xxxxx-xxxxx" required />
      {:else}
        <!-- svelte-ignore a11y_autofocus -->
        <input
          name="code"
          inputmode="numeric"
          autocomplete="one-time-code"
          pattern="[0-9 ]*"
          maxlength="7"
          placeholder="123456"
          autofocus
          required
        />
      {/if}
    </label>
    <button class="primary wide" disabled={busy}>{busy ? m.checking : m.submit}</button>
  </form>
  <p class="muted center small">
    <button type="button" class="link" onclick={() => (recovery = !recovery)}>
      {recovery ? m.useApp : m.useRecovery}
    </button>
  </p>
  <p class="muted center small">
    {m.lostAccess}
  </p>
</AuthCard>

<style>
  .wide {
    width: 100%;
    padding: 11px;
  }

  .center {
    text-align: center;
    margin-top: 16px;
  }

  .link,
  .link:hover:not(:disabled) {
    background: none;
    border: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }

  .alert a {
    margin-left: 6px;
  }
</style>
