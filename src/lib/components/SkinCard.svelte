<script lang="ts">
  import { enhance } from '$app/forms';
  import { formatDate } from '$lib/format';
  import SkinViewer from './SkinViewer.svelte';

  type SkinInfo = { skin: string | null; model: 'classic' | 'slim'; cape: string | null };

  let {
    initial,
    accounts,
    notice = null,
  }: {
    initial: SkinInfo;
    accounts: { uuid: string; name: string; verifiedAt: Date | string }[];
    notice?: { kind: string; text?: string } | null;
  } = $props();

  // Seeded once from the server; afterwards each request answers with the new state.
  // svelte-ignore state_referenced_locally
  let info = $state<SkinInfo>({ ...initial });
  let busy = $state(false);
  let error = $state('');
  let success = $state('');

  const textureUrl = (sha: string | null) => (sha ? `/api/skins/textures/${sha}.png` : null);

  async function send(method: string, query: string, body?: BodyInit, contentType?: string) {
    busy = true;
    error = '';
    success = '';
    try {
      const response = await fetch(`/cuenta/skin${query}`, {
        method,
        body,
        headers: contentType ? { 'content-type': contentType } : undefined,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        error = data.error ?? 'No se ha podido guardar.';
        return false;
      }
      info = data;
      return true;
    } catch {
      error = 'No hay conexión con la web.';
      return false;
    } finally {
      busy = false;
    }
  }

  async function upload(kind: 'skin' | 'cape', event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const query = kind === 'skin' ? `?kind=skin&model=${info.model}` : '?kind=cape';
    if (await send('PUT', query, file, 'image/png')) {
      success = kind === 'skin' ? 'Skin guardada.' : 'Capa guardada.';
    }
  }

  async function setModel(model: 'classic' | 'slim') {
    if (model === info.model) return;
    await send('PATCH', '', JSON.stringify({ model }), 'application/json');
  }

  async function remove(kind: 'skin' | 'cape') {
    if (await send('DELETE', `?kind=${kind}`)) success = kind === 'skin' ? 'Skin quitada.' : 'Capa quitada.';
  }
</script>

<section class="card skin-card">
  <h3>Skin y capa</h3>
  <p class="muted small">
    Las ve en cualquier mundo o servidor todo el que juegue desde Takumi Launcher (instala solo el mod Takumi Skins
    en las instancias con Fabric, Quilt, Forge o NeoForge de Minecraft 1.21.1 y 26.1 a 26.3). Los cambios llegan al juego en unos minutos,
    o al momento con <code>/takumiskins recargar</code>.
  </p>
  {#if error}<div class="alert error">{error}</div>{/if}
  {#if success}<div class="alert success">{success}</div>{/if}
  {#if notice}<div class="alert {notice.kind}">{notice.text}</div>{/if}

  <div class="layout">
    <SkinViewer skin={textureUrl(info.skin)} cape={textureUrl(info.cape)} model={info.model} />

    <div class="stack controls">
      <div class="field">
        <span>Skin (PNG de 64×64 o 64×32)</span>
        <div class="row">
          <label class="btn" class:disabled={busy}>
            {info.skin ? 'Cambiar skin' : 'Subir skin'}
            <input type="file" accept="image/png" disabled={busy} onchange={(e) => upload('skin', e)} hidden />
          </label>
          {#if info.skin}
            <button class="ghost danger" disabled={busy} onclick={() => remove('skin')}>Quitar</button>
          {/if}
        </div>
      </div>

      <div class="field">
        <span>Brazos</span>
        <div class="row" role="radiogroup" aria-label="Modelo de brazos">
          <button class:primary={info.model === 'classic'} disabled={busy} onclick={() => setModel('classic')}>
            Clásicos (Steve)
          </button>
          <button class:primary={info.model === 'slim'} disabled={busy} onclick={() => setModel('slim')}>
            Finos (Alex)
          </button>
        </div>
      </div>

      <div class="field">
        <span>Capa (PNG de 64×32, o 128×64 hasta 512×256 en HD)</span>
        <div class="row">
          <label class="btn" class:disabled={busy}>
            {info.cape ? 'Cambiar capa' : 'Subir capa'}
            <input type="file" accept="image/png" disabled={busy} onchange={(e) => upload('cape', e)} hidden />
          </label>
          {#if info.cape}
            <button class="ghost danger" disabled={busy} onclick={() => remove('cape')}>Quitar</button>
          {/if}
        </div>
      </div>

      <div class="field">
        <span>Cuentas premium vinculadas</span>
        {#if accounts.length}
          <ul>
            {#each accounts as account (account.uuid)}
              <li class="row">
                <strong>{account.name}</strong>
                <span class="muted small">desde {formatDate(account.verifiedAt)}</span>
                <div class="spacer"></div>
                <form method="POST" action="?/unlinkMinecraft" use:enhance>
                  <input type="hidden" name="uuid" value={account.uuid} />
                  <button class="ghost danger">Desvincular</button>
                </form>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="muted small">
            Ninguna. Al iniciar sesión con Microsoft en Takumi Launcher, tu cuenta premium se vincula sola y tu skin de
            Takumi también se ve en servidores premium.
          </p>
        {/if}
      </div>
    </div>
  </div>
</section>

<style>
  .skin-card {
    margin-top: 16px;
  }

  .skin-card h3 {
    margin-bottom: 4px;
  }

  .skin-card > p,
  .skin-card > .alert {
    margin-bottom: 14px;
  }

  .layout {
    display: flex;
    gap: 24px;
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .controls {
    flex: 1;
    min-width: 240px;
  }

  .btn.disabled {
    opacity: 0.6;
    pointer-events: none;
  }

  ul {
    list-style: none;
    padding: 0;
  }

  li {
    gap: 10px;
    padding: 6px 0;
  }
</style>
