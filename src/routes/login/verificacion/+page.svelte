<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import AuthCard from '$lib/components/AuthCard.svelte';

  let { form } = $props();
  let busy = $state(false);
  let recovery = $state(false);
  const loginHref = $derived(`/login${page.url.search}`);
</script>

<svelte:head>
  <title>Verificación en dos pasos · Takumi Launcher</title>
</svelte:head>

<AuthCard
  title="Verificación en dos pasos"
  subtitle={recovery
    ? 'Escribe uno de tus códigos de recuperación. Cada uno sirve una sola vez.'
    : 'Escribe el código de 6 dígitos de tu app de autenticación.'}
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
        {form.error}
        {#if 'expired' in form && form.expired}<a href={loginHref}>Volver a iniciar sesión</a>{/if}
      </div>
    {/if}
    <label class="field">
      <span>{recovery ? 'Código de recuperación' : 'Código'}</span>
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
    <button class="primary wide" disabled={busy}>{busy ? 'Comprobando…' : 'Verificar'}</button>
  </form>
  <p class="muted center small">
    <button type="button" class="link" onclick={() => (recovery = !recovery)}>
      {recovery ? 'Usar el código de la app' : '¿No tienes el móvil? Usa un código de recuperación'}
    </button>
  </p>
  <p class="muted center small">
    Si has perdido el móvil y los códigos de recuperación, pide a un administrador que desactive tu verificación en dos
    pasos.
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
