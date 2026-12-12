<script lang="ts">
  import { enhance } from '$app/forms';
  import { i18n } from '$lib/i18n';

  let { data, form } = $props();
  const user = $derived(data.user!);
  let copied = $state(false);
  const m = $derived(i18n.m.twoFactor);

  const codes = $derived(form && 'recoveryCodes' in form ? (form.recoveryCodes as string[]) : null);
  /** The secret in groups of four, easier to type into an app by hand. */
  const groupedSecret = $derived(data.setup?.secret.match(/.{1,4}/g)?.join(' ') ?? '');

  function message(action: string) {
    if (form?.action !== action) return null;
    return 'error' in form && form.error
      ? { kind: 'error', text: i18n.server(form.error) }
      : { kind: 'success', text: 'success' in form ? i18n.server(form.success ?? '') : '' };
  }

  async function copyCodes() {
    if (!codes) return;
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      copied = true;
    } catch {
      copied = false;
    }
  }
</script>

<svelte:head>
  <title>{m.title}</title>
</svelte:head>

<div class="container page narrow">
  <div class="page-head">
    <h1>{m.heading}</h1>
    <a class="btn ghost" href={i18n.path('/cuenta')}>{m.back}</a>
  </div>

  {#if data.required && !data.status.enabled}
    <div class="alert error">
      {m.required(i18n.m.labels.role[user.role].toLowerCase())}
    </div>
  {/if}

  {#if codes}
    <section class="card codes-card">
      <h3>{m.codesTitle}</h3>
      <p class="muted small">{m.codesSave} <strong>{m.codesOnce}</strong>{m.codesUse}</p>
      <ol class="codes">
        {#each codes as code (code)}<li><code>{code}</code></li>{/each}
      </ol>
      <button type="button" onclick={copyCodes}>{copied ? m.copied : m.copy}</button>
    </section>
  {/if}

  {#if data.status.enabled}
    <section class="card">
      <h3>{m.enabled} <span class="badge success">2FA</span></h3>
      {#if message('enable')}<div class="alert success">{message('enable')?.text}</div>{/if}
      <p class="muted">{m.since(i18n.date(data.status.enabledAt))}</p>
      {#if data.usedRecovery}
        <div class="alert error">
          {m.usedRecovery}
        </div>
      {/if}
      <p class:warning-text={data.status.remainingCodes <= 3}>
        {m.remaining} <strong>{data.status.remainingCodes}</strong> {m.remainingEnd}
      </p>
    </section>

    <div class="grid-2">
      <section class="card">
        <h3>{m.newCodes}</h3>
        <form method="POST" action="?/regenerate" class="stack" use:enhance>
          {#if message('regenerate')}<div class="alert {message('regenerate')?.kind}">{message('regenerate')?.text}</div>{/if}
          <p class="muted small">{m.oldCodesStop}</p>
          <label class="field">
            <span>{m.appCode}</span>
            <input name="code" inputmode="numeric" autocomplete="one-time-code" required />
          </label>
          <button>{m.generate}</button>
        </form>
      </section>

      <section class="card">
        <h3>{m.disable}</h3>
        <form method="POST" action="?/disable" class="stack" use:enhance>
          {#if message('disable')}<div class="alert {message('disable')?.kind}">{message('disable')?.text}</div>{/if}
          {#if data.required}
            <p class="muted small">{m.roleNeedsIt}</p>
          {/if}
          <label class="field">
            <span>{m.password}</span>
            <input name="password" type="password" autocomplete="current-password" required />
          </label>
          <label class="field">
            <span>{m.appOrRecovery}</span>
            <input name="code" autocomplete="one-time-code" required />
          </label>
          <button class="btn danger">{m.disableButton}</button>
        </form>
      </section>
    </div>
  {:else if data.setup}
    <section class="card">
      <h3>{m.setupTitle}</h3>
      {#if message('disable')}<div class="alert success">{message('disable')?.text}</div>{/if}
      <p class="muted">{m.setupIntro}</p>
      <ol class="steps">
        <li>{m.stepApp}</li>
        <li>
          {m.stepScan}
          <div class="qr" aria-label={m.qrLabel}>
            <!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG generated on the server from our own data. -->
            {@html data.setup.qrSvg}
          </div>
          <p class="muted small">{m.manualKey}</p>
          <code class="secret">{groupedSecret}</code>
        </li>
        <li>
          {m.stepConfirm}
          <form method="POST" action="?/enable" class="stack confirm" use:enhance>
            {#if message('enable')}<div class="alert {message('enable')?.kind}">{message('enable')?.text}</div>{/if}
            <label class="field">
              <span>{m.sixDigits}</span>
              <input
                name="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9 ]*"
                maxlength="7"
                placeholder="123456"
                required
              />
            </label>
            <button class="primary">{m.enableButton}</button>
          </form>
        </li>
      </ol>
    </section>
  {/if}
</div>

<style>
  .page-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  section + section,
  .grid-2,
  .alert + section {
    margin-top: 16px;
  }

  .steps {
    padding-left: 20px;
  }

  .steps > li + li {
    margin-top: 18px;
  }

  .qr {
    width: 200px;
    max-width: 100%;
    margin: 12px 0;
    border-radius: var(--radius);
    overflow: hidden;
  }

  .qr :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }

  .secret {
    display: inline-block;
    padding: 6px 10px;
    border-radius: var(--radius);
    background: var(--surface-2);
    font-size: 1.05em;
    letter-spacing: 0.05em;
    word-break: break-all;
  }

  .confirm {
    margin-top: 10px;
    max-width: 280px;
  }

  .codes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 6px 16px;
    padding-left: 20px;
    margin: 12px 0;
  }

  .codes code {
    font-size: 1.05em;
  }

  .warning-text {
    color: var(--warning);
  }
</style>
