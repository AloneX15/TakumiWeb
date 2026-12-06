<script lang="ts">
  import { enhance } from '$app/forms';
  import { ROLE_LABELS, formatDate } from '$lib/format';

  let { data, form } = $props();
  const user = $derived(data.user!);
  let copied = $state(false);

  const codes = $derived(form && 'recoveryCodes' in form ? (form.recoveryCodes as string[]) : null);
  /** The secret in groups of four, easier to type into an app by hand. */
  const groupedSecret = $derived(data.setup?.secret.match(/.{1,4}/g)?.join(' ') ?? '');

  function message(action: string) {
    if (form?.action !== action) return null;
    return 'error' in form && form.error
      ? { kind: 'error', text: form.error }
      : { kind: 'success', text: 'success' in form ? form.success : '' };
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
  <title>Verificación en dos pasos · Takumi Launcher</title>
</svelte:head>

<div class="container page narrow">
  <div class="page-head">
    <h1>Verificación en dos pasos</h1>
    <a class="btn ghost" href="/cuenta">Volver a mi cuenta</a>
  </div>

  {#if data.required && !data.status.enabled}
    <div class="alert error">
      Tu cuenta es de {ROLE_LABELS[user.role].toLowerCase()}: tienes que activar la verificación en dos pasos para usar
      el panel de administración y las funciones de tu rol.
    </div>
  {/if}

  {#if codes}
    <section class="card codes-card">
      <h3>Tus códigos de recuperación</h3>
      <p class="muted small">
        Guárdalos ahora en un sitio seguro (un gestor de contraseñas, por ejemplo): <strong>no se volverán a mostrar</strong>.
        Cada código sirve una sola vez para entrar si no tienes el móvil.
      </p>
      <ol class="codes">
        {#each codes as code (code)}<li><code>{code}</code></li>{/each}
      </ol>
      <button type="button" onclick={copyCodes}>{copied ? 'Copiados' : 'Copiar los códigos'}</button>
    </section>
  {/if}

  {#if data.status.enabled}
    <section class="card">
      <h3>Activada <span class="badge success">2FA</span></h3>
      {#if message('enable')}<div class="alert success">{message('enable')?.text}</div>{/if}
      <p class="muted">
        Desde el {formatDate(data.status.enabledAt)}. Al iniciar sesión en la web o en el launcher te pediremos el código
        de tu app de autenticación.
      </p>
      {#if data.usedRecovery}
        <div class="alert error">
          Has entrado con un código de recuperación. Si has perdido el móvil, desactiva la verificación y vuelve a
          activarla con el nuevo.
        </div>
      {/if}
      <p class:warning-text={data.status.remainingCodes <= 3}>
        Te quedan <strong>{data.status.remainingCodes}</strong> códigos de recuperación sin usar.
      </p>
    </section>

    <div class="grid-2">
      <section class="card">
        <h3>Códigos de recuperación nuevos</h3>
        <form method="POST" action="?/regenerate" class="stack" use:enhance>
          {#if message('regenerate')}<div class="alert {message('regenerate')?.kind}">{message('regenerate')?.text}</div>{/if}
          <p class="muted small">Los códigos anteriores dejarán de funcionar.</p>
          <label class="field">
            <span>Código de tu app</span>
            <input name="code" inputmode="numeric" autocomplete="one-time-code" required />
          </label>
          <button>Generar códigos nuevos</button>
        </form>
      </section>

      <section class="card">
        <h3>Desactivar</h3>
        <form method="POST" action="?/disable" class="stack" use:enhance>
          {#if message('disable')}<div class="alert {message('disable')?.kind}">{message('disable')?.text}</div>{/if}
          {#if data.required}
            <p class="muted small">Tu rol la exige: si la desactivas, tendrás que volver a activarla para administrar.</p>
          {/if}
          <label class="field">
            <span>Contraseña</span>
            <input name="password" type="password" autocomplete="current-password" required />
          </label>
          <label class="field">
            <span>Código de tu app o de recuperación</span>
            <input name="code" autocomplete="one-time-code" required />
          </label>
          <button class="btn danger">Desactivar la verificación</button>
        </form>
      </section>
    </div>
  {:else if data.setup}
    <section class="card">
      <h3>Activar la verificación en dos pasos</h3>
      {#if message('disable')}<div class="alert success">{message('disable')?.text}</div>{/if}
      <p class="muted">
        Además de tu contraseña, al iniciar sesión te pediremos un código de 6 dígitos que cambia cada 30 segundos. Así,
        aunque alguien consiga tu contraseña, no podrá entrar en tu cuenta.
      </p>
      <ol class="steps">
        <li>
          Instala una app de autenticación en tu móvil: Google Authenticator, Microsoft Authenticator, Aegis, 2FAS,
          1Password, Bitwarden… cualquiera vale.
        </li>
        <li>
          En la app, añade una cuenta y escanea este código QR.
          <div class="qr" aria-label="Código QR para la app de autenticación">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG generated on the server from our own data. -->
            {@html data.setup.qrSvg}
          </div>
          <p class="muted small">
            ¿No puedes escanearlo? Elige «Introducir clave» en la app y escribe esta clave (tipo «Basada en el tiempo»):
          </p>
          <code class="secret">{groupedSecret}</code>
        </li>
        <li>
          Escribe el código que muestra la app para confirmar.
          <form method="POST" action="?/enable" class="stack confirm" use:enhance>
            {#if message('enable')}<div class="alert {message('enable')?.kind}">{message('enable')?.text}</div>{/if}
            <label class="field">
              <span>Código de 6 dígitos</span>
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
            <button class="primary">Activar</button>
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
