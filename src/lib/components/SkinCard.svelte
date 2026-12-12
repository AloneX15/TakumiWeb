<script lang="ts">
  import { enhance } from '$app/forms';
  import { i18n } from '$lib/i18n';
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

  const m = $derived(i18n.m.skin);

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
        error = data.error ? i18n.server(data.error) : m.saveFailed;
        return false;
      }
      info = data;
      return true;
    } catch {
      error = m.offline;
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
      success = kind === 'skin' ? m.skinSaved : m.capeSaved;
    }
  }

  async function setModel(model: 'classic' | 'slim') {
    if (model === info.model) return;
    await send('PATCH', '', JSON.stringify({ model }), 'application/json');
  }

  async function remove(kind: 'skin' | 'cape') {
    if (await send('DELETE', `?kind=${kind}`)) success = kind === 'skin' ? m.skinRemoved : m.capeRemoved;
  }
</script>

<section class="card skin-card">
  <h3>{m.title}</h3>
  <p class="muted small">{m.intro} <code>{m.reloadCommand}</code>.</p>
  {#if error}<div class="alert error">{error}</div>{/if}
  {#if success}<div class="alert success">{success}</div>{/if}
  {#if notice}<div class="alert {notice.kind}">{notice.text}</div>{/if}

  <div class="layout">
    <SkinViewer skin={textureUrl(info.skin)} cape={textureUrl(info.cape)} model={info.model} />

    <div class="stack controls">
      <div class="field">
        <span>{m.skin}</span>
        <div class="row">
          <label class="btn" class:disabled={busy}>
            {info.skin ? m.changeSkin : m.uploadSkin}
            <input type="file" accept="image/png" disabled={busy} onchange={(e) => upload('skin', e)} hidden />
          </label>
          {#if info.skin}
            <button class="ghost danger" disabled={busy} onclick={() => remove('skin')}>{m.remove}</button>
          {/if}
        </div>
      </div>

      <div class="field">
        <span>{m.arms}</span>
        <div class="row" role="radiogroup" aria-label={m.armsModel}>
          <button class:primary={info.model === 'classic'} disabled={busy} onclick={() => setModel('classic')}>
            {m.classic}
          </button>
          <button class:primary={info.model === 'slim'} disabled={busy} onclick={() => setModel('slim')}>
            {m.slim}
          </button>
        </div>
      </div>

      <div class="field">
        <span>{m.cape}</span>
        <div class="row">
          <label class="btn" class:disabled={busy}>
            {info.cape ? m.changeCape : m.uploadCape}
            <input type="file" accept="image/png" disabled={busy} onchange={(e) => upload('cape', e)} hidden />
          </label>
          {#if info.cape}
            <button class="ghost danger" disabled={busy} onclick={() => remove('cape')}>{m.remove}</button>
          {/if}
        </div>
      </div>

      <div class="field">
        <span>{m.linked}</span>
        {#if accounts.length}
          <ul>
            {#each accounts as account (account.uuid)}
              <li class="row">
                <strong>{account.name}</strong>
                <span class="muted small">{m.since(i18n.date(account.verifiedAt))}</span>
                <div class="spacer"></div>
                <form method="POST" action="?/unlinkMinecraft" use:enhance>
                  <input type="hidden" name="uuid" value={account.uuid} />
                  <button class="ghost danger">{m.unlink}</button>
                </form>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="muted small">{m.none}</p>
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
