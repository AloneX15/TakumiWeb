<script lang="ts">
  import { enhance } from '$app/forms';
  import { onMount } from 'svelte';
  import { formatDateTime } from '$lib/format';
  import { LOADER_LABELS, LOCKABLE_DIRS } from '$lib/instance-paths';

  type Values = {
    name: string;
    description: string;
    minecraftVersion: string;
    loader: string;
    loaderVersion: string | null;
    serverAddress: string | null;
    lockedDirs: string[];
  };
  type McVersion = { id: string; type: string };
  type LoaderVersion = { version: string; stable: boolean };
  type ServerStatus =
    | { online: true; version: string; players: { online: number; max: number }; latencyMs: number; motd: string; gateInModList: boolean | null }
    | { online: false; error: string };
  type GateConnection =
    | { state: 'no-key' | 'never' }
    | { state: 'connected' | 'stale'; seenAt: string; version: string | null };

  let {
    values,
    action = '',
    submitLabel,
    error = null,
    success = null,
    instanceId = null,
  }: {
    values: Values;
    action?: string;
    submitLabel: string;
    error?: string | null;
    success?: string | null;
    /** Set when editing an existing instance: the server check then also says whether its Takumi Gate is connected. */
    instanceId?: string | null;
  } = $props();

  // svelte-ignore state_referenced_locally
  let loader = $state(values.loader);
  // svelte-ignore state_referenced_locally
  let minecraft = $state(values.minecraftVersion);
  // svelte-ignore state_referenced_locally
  let loaderVersion = $state(values.loaderVersion ?? '');
  // svelte-ignore state_referenced_locally
  let address = $state(values.serverAddress ?? '');

  // ─── Versions ───────────────────────────────────────────────────────────────

  let mcVersions = $state<McVersion[]>([]);
  let mcState = $state<'loading' | 'ready' | 'unavailable'>('loading');
  // svelte-ignore state_referenced_locally
  let showSnapshots = $state(!/^\d+\.\d+(\.\d+)?$/.test(values.minecraftVersion));
  let loaderList = $state<LoaderVersion[]>([]);
  let loaderState = $state<'idle' | 'loading' | 'ready' | 'unavailable'>('idle');

  const visibleMc = $derived(
    mcVersions.filter((v) => v.type === 'release' || showSnapshots || v.id === minecraft),
  );
  // The saved value stays selectable even if the source no longer lists it.
  const mcOptions = $derived(
    minecraft && !visibleMc.some((v) => v.id === minecraft) ? [{ id: minecraft, type: 'release' }, ...visibleMc] : visibleMc,
  );
  // Only stable loader versions are listed until the organizer asks for the betas.
  let showBetas = $state(false);
  const hasStable = $derived(loaderList.some((v) => v.stable));
  const hasBetas = $derived(loaderList.some((v) => !v.stable));
  // A Minecraft version whose builds are all betas lists them anyway: there would be nothing to pick otherwise. The
  // selected one always stays, so a saved beta is never hidden.
  const shownLoaderList = $derived(
    loaderList.filter((v) => v.stable || showBetas || !hasStable || v.version === loaderVersion),
  );
  const loaderOptions = $derived(
    loaderVersion && !loaderList.some((v) => v.version === loaderVersion)
      ? [{ version: loaderVersion, stable: false }, ...shownLoaderList]
      : shownLoaderList,
  );

  onMount(async () => {
    try {
      const response = await fetch('/instancias/versiones');
      const data = await response.json();
      mcVersions = data.minecraft ?? [];
      mcState = response.ok && !data.unavailable && mcVersions.length ? 'ready' : 'unavailable';
      if (!minecraft && mcVersions.length) minecraft = mcVersions.find((v) => v.type === 'release')?.id ?? '';
    } catch {
      mcState = 'unavailable';
    }
  });

  let loaderRequest = 0;
  $effect(() => {
    const currentLoader = loader;
    const currentMc = minecraft;
    const id = ++loaderRequest;
    loaderList = [];
    if (currentLoader === 'vanilla' || !currentMc) {
      loaderState = 'idle';
      return;
    }
    loaderState = 'loading';
    fetch(`/instancias/versiones?loader=${encodeURIComponent(currentLoader)}&minecraft=${encodeURIComponent(currentMc)}`)
      .then(async (response) => {
        const data = await response.json();
        if (id !== loaderRequest) return;
        loaderList = data.loader ?? [];
        loaderState = response.ok && !data.unavailable ? 'ready' : 'unavailable';
      })
      .catch(() => {
        if (id === loaderRequest) loaderState = 'unavailable';
      });
  });

  /** Same order as the launcher's new-instance dialog. */
  const LOADER_ORDER = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'] as const;

  /** Forge lists builds as "<minecraft>-<build>"; show only the build, as the launcher does. */
  function loaderVersionLabel(version: string, mc: string) {
    return version.startsWith(`${mc}-`) ? version.slice(mc.length + 1) : version;
  }

  /** Same labels as the launcher: Forge only marks its recommended build, for the rest a non-stable one is a beta. */
  function versionTag(stable: boolean) {
    if (loader === 'forge') return stable ? ' (recomendada)' : '';
    return stable ? '' : ' (beta)';
  }

  // A version picked for another loader or Minecraft version would not exist: back to "latest".
  // svelte-ignore state_referenced_locally
  let lastCombo = `${values.loader}|${values.minecraftVersion}`;
  $effect(() => {
    const combo = `${loader}|${minecraft}`;
    if (combo !== lastCombo) {
      lastCombo = combo;
      loaderVersion = '';
    }
  });

  // ─── Server check ───────────────────────────────────────────────────────────

  let server = $state<ServerStatus | null>(null);
  let gate = $state<GateConnection | null>(null);
  let checking = $state(false);
  let checkRequest = 0;

  async function checkNow() {
    const value = address.trim();
    const id = ++checkRequest;
    if (!value) {
      server = null;
      gate = null;
      checking = false;
      return;
    }
    checking = true;
    try {
      const query = new URLSearchParams({ address: value });
      if (instanceId) query.set('instance', instanceId);
      const response = await fetch(`/instancias/servidor?${query}`);
      const data = await response.json();
      if (id !== checkRequest) return;
      if (!response.ok) {
        server = { online: false, error: data.error ?? 'No se ha podido comprobar.' };
        gate = null;
      } else {
        server = data.server;
        gate = data.gate;
      }
    } catch {
      if (id === checkRequest) server = { online: false, error: 'No hay conexión con la web.' };
    } finally {
      if (id === checkRequest) checking = false;
    }
  }

  // Checks on its own a moment after the organizer stops typing (and once on load).
  $effect(() => {
    void address;
    const timer = setTimeout(checkNow, 700);
    return () => clearTimeout(timer);
  });

  const versionMismatch = $derived(
    server?.online && minecraft && server.version && !server.version.includes(minecraft) ? server.version : null,
  );

  function ago(iso: string) {
    const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    return seconds < 90 ? `hace ${seconds} s` : `hace ${Math.round(seconds / 60)} min`;
  }

  const DIR_HELP: Record<string, string> = {
    mods: 'Nadie puede añadir mods propios',
    resourcepacks: 'Solo los packs de texturas de la instancia',
    shaderpacks: 'Solo los shaders de la instancia',
    config: 'Se borra cualquier configuración que no esté aquí',
    datapacks: 'Solo los datapacks de la instancia',
  };
</script>

<form method="POST" {action} class="stack" use:enhance={() => ({ update }) => update({ reset: false })}>
  {#if error}<div class="alert error">{error}</div>{/if}
  {#if success}<div class="alert success">{success}</div>{/if}

  <label class="field">
    <span>Nombre</span>
    <input name="name" value={values.name} minlength="3" maxlength="60" required placeholder="Evento de Halloween" />
  </label>

  <label class="field">
    <span>Descripción</span>
    <textarea name="description" maxlength="500" rows="3" placeholder="Qué es el evento, normas, horario…">{values.description}</textarea>
  </label>

  <!-- Same layout and wording as "Nueva instancia" in Takumi Launcher. -->
  <div class="field">
    <label for="mc-version">Versión de Minecraft</label>
    {#if mcState === 'unavailable'}
      <input id="mc-version" name="minecraftVersion" bind:value={minecraft} maxlength="32" required placeholder="1.21.1" />
      <small class="muted">No se ha podido cargar la lista: escríbela.</small>
    {:else}
      <select id="mc-version" name="minecraftVersion" bind:value={minecraft} required disabled={mcState === 'loading' && !minecraft}>
        {#if mcState === 'loading' && !minecraft}<option value="">Cargando versiones…</option>{/if}
        {#each mcOptions as v (v.id)}
          <option value={v.id}>{v.id}{v.type === 'release' ? '' : ` (${v.type.replace('_', ' ')})`}</option>
        {/each}
      </select>
      <label class="check small muted">
        <input type="checkbox" bind:checked={showSnapshots} />
        <span>Mostrar snapshots y versiones antiguas</span>
      </label>
    {/if}
  </div>

  <div class="field">
    <span class="field-label" id="loader-label">Cargador de mods</span>
    <input type="hidden" name="loader" value={loader} />
    <div class="segmented" role="radiogroup" aria-labelledby="loader-label">
      {#each LOADER_ORDER as option}
        <button
          type="button"
          role="radio"
          aria-checked={loader === option}
          class:selected={loader === option}
          onclick={() => (loader = option)}
        >
          {LOADER_LABELS[option]}
        </button>
      {/each}
    </div>
  </div>

  {#if loader !== 'vanilla'}
    <div class="field">
      <label for="loader-version">Versión de {LOADER_LABELS[loader as keyof typeof LOADER_LABELS]}</label>
      {#if loaderState === 'unavailable'}
        <input id="loader-version" name="loaderVersion" bind:value={loaderVersion} maxlength="64" placeholder="Vacío = la última estable" />
        <small class="muted">No se ha podido cargar la lista: escríbela o déjala vacía.</small>
      {:else}
        <select
          id="loader-version"
          name="loaderVersion"
          bind:value={loaderVersion}
          disabled={loaderState === 'loading' || (loaderState === 'ready' && loaderList.length === 0)}
        >
          {#if loaderState === 'loading'}
            <option value="">Cargando…</option>
          {:else if loaderState === 'ready' && loaderList.length === 0}
            <option value="">No disponible para {minecraft}</option>
          {:else}
            <option value="">Última estable (recomendada)</option>
            {#each loaderOptions as v (v.version)}
              <option value={v.version}>{loaderVersionLabel(v.version, minecraft)}{versionTag(v.stable)}</option>
            {/each}
          {/if}
        </select>
        {#if loaderState === 'ready' && loaderList.length > 0 && hasBetas}
          {#if hasStable}
            <label class="check small muted">
              <input type="checkbox" bind:checked={showBetas} />
              <span>{loader === 'forge' ? 'Mostrar también las no recomendadas' : 'Mostrar versiones beta'}</span>
            </label>
          {:else}
            <small class="muted">
              {LOADER_LABELS[loader as keyof typeof LOADER_LABELS]} solo tiene versiones beta para Minecraft {minecraft}.
            </small>
          {/if}
        {/if}
      {/if}
    </div>
  {/if}

  <div class="field">
    <label for="server-address">Servidor del evento</label>
    <div class="row address">
      <input id="server-address" name="serverAddress" bind:value={address} maxlength="255" placeholder="evento.ejemplo.com:25565" />
      {#if address.trim()}
        <button type="button" class="ghost" disabled={checking} onclick={checkNow}>{checking ? 'Comprobando…' : 'Comprobar'}</button>
      {/if}
    </div>
    <small class="muted">El launcher entra directamente a este servidor al pulsar «Jugar». Opcional.</small>

    {#if address.trim()}
      <ul class="checks small" aria-live="polite">
        <li>
          <span class="label">Servidor</span>
          {#if checking && !server}
            <span class="muted">Comprobando…</span>
          {:else if server?.online}
            <span class="ok">● Encendido</span>
            <span class="muted">
              {server.version || 'versión desconocida'} · {server.players.online}/{server.players.max} jugadores · {server.latencyMs} ms
            </span>
          {:else if server}
            <span class="bad">● Sin respuesta</span>
            <span class="muted">{server.error}</span>
          {/if}
        </li>
        {#if versionMismatch}
          <li class="warn">El servidor dice ser «{versionMismatch}» y la instancia es Minecraft {minecraft}.</li>
        {/if}
        <li>
          <span class="label">Takumi Gate</span>
          {#if gate?.state === 'connected'}
            <span class="ok">● Conectado</span>
            <span class="muted">
              {gate.version ? `versión ${gate.version}, ` : ''}último contacto {ago(gate.seenAt)}
            </span>
          {:else if gate?.state === 'stale'}
            <span class="bad">● Sin contacto</span>
            <span class="muted">
              Último contacto el {formatDateTime(gate.seenAt)}. El servidor está apagado, ya no tiene Takumi Gate o usa otra
              clave.
            </span>
          {:else if gate?.state === 'never'}
            <span class="bad">● No detectado</span>
            <span class="muted">
              Ningún servidor ha contactado aún con esta clave: instala Takumi Gate y su configuración en el servidor y
              reinícialo.
            </span>
          {:else if gate?.state === 'no-key'}
            <span class="bad">● Sin clave</span>
            <span class="muted">Genera la clave del servidor más abajo e instálala en el servidor del evento.</span>
          {:else if server?.online && server.gateInModList !== null}
            {#if server.gateInModList}
              <span class="ok">● En la lista de mods del servidor</span>
            {:else}
              <span class="bad">● No está en la lista de mods del servidor</span>
            {/if}
          {:else if !instanceId}
            <span class="muted">Se comprueba al configurar la clave del servidor, en los ajustes de la instancia.</span>
          {:else if checking}
            <span class="muted">Comprobando…</span>
          {/if}
        </li>
        {#if gate?.state === 'connected' && server?.online === false}
          <li class="warn">
            Takumi Gate está conectado pero esta dirección no responde: revisa la dirección o el puerto que ven los
            jugadores.
          </li>
        {/if}
      </ul>
    {/if}
  </div>

  <fieldset>
    <legend>Carpetas bloqueadas</legend>
    <p class="muted small">
      En estas carpetas el launcher elimina cualquier archivo que no esté en la instancia, así los jugadores no pueden
      añadir los suyos.
    </p>
    {#each LOCKABLE_DIRS as dir}
      <label class="check">
        <input type="checkbox" name="lockedDirs" value={dir} checked={values.lockedDirs.includes(dir)} />
        <span><code>{dir}/</code> <span class="muted small">— {DIR_HELP[dir]}</span></span>
      </label>
    {/each}
  </fieldset>

  <div><button class="primary">{submitLabel}</button></div>
</form>

<style>
  /* Same look as the global `label.field`, for fields that hold more than one control. */
  div.field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  div.field > label:first-child {
    font-size: 13px;
    color: var(--muted);
  }

  .field-label {
    font-size: 13px;
    color: var(--muted);
  }

  /* Loader buttons, like the launcher's. */
  .segmented {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 6px;
  }

  .segmented button {
    padding: 8px 4px;
  }

  .segmented button.selected {
    background: var(--accent-soft);
    border-color: var(--accent);
  }

  @media (max-width: 520px) {
    .segmented {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  .address input {
    flex: 1;
    min-width: 0;
  }

  .checks {
    list-style: none;
    margin: 8px 0 0;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .checks li {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
  }

  .checks .label {
    min-width: 96px;
    font-weight: 600;
  }

  .ok {
    color: var(--success);
    font-weight: 600;
  }

  .bad {
    color: var(--danger);
    font-weight: 600;
  }

  .warn {
    color: var(--warning);
    font-size: 12px;
  }

  fieldset {
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  legend {
    padding: 0 6px;
    font-weight: 600;
  }

  small {
    font-size: 12px;
  }

</style>
