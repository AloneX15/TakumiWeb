<script lang="ts">
  import { enhance } from '$app/forms';
  import Seo from '$lib/components/Seo.svelte';
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { i18n } from '$lib/i18n';

  let { form } = $props();
  let busy = $state(false);
  const m = $derived(i18n.m.register);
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
    {#if form?.error}<div class="alert error">{i18n.server(form.error)}</div>{/if}
    <label class="field">
      <span>{m.username}</span>
      <input
        name="username"
        value={form?.username ?? ''}
        autocomplete="username"
        minlength="3"
        maxlength="16"
        pattern="[A-Za-z0-9_]+"
        title={m.usernameRule}
        required
      />
      <small class="muted">
        {m.usernameRule} {m.usernameHelp}
      </small>
    </label>
    <label class="field">
      <span>{m.email}</span>
      <input name="email" type="email" value={form?.email ?? ''} autocomplete="email" required />
    </label>
    <label class="field">
      <span>{m.password}</span>
      <input name="password" type="password" autocomplete="new-password" minlength="8" required />
    </label>
    <label class="field">
      <span>{m.confirm}</span>
      <input name="confirm" type="password" autocomplete="new-password" minlength="8" required />
    </label>
    <label class="check small">
      <input type="checkbox" name="terms" required />
      <!-- In a new tab, so reading them does not lose the form. -->
      <span>
        {m.terms.accept} <a href={i18n.path('/condiciones')} target="_blank">{m.terms.terms}</a>
        {m.terms.and} <a href={i18n.path('/privacidad')} target="_blank">{m.terms.privacy}</a>.
      </span>
    </label>
    <button class="primary wide" disabled={busy}>{busy ? m.submitting : m.submit}</button>
  </form>
  <p class="muted center">{m.haveAccount} <a href={i18n.path('/login')}>{m.signIn}</a></p>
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

  small {
    font-size: 12px;
  }
</style>
