<script lang="ts">
  import { enhance } from '$app/forms';
  import ReleaseForm from '$lib/components/ReleaseForm.svelte';
  import { PLATFORM_NAMES, kindLabel } from '$lib/downloads';
  import { formatBytes } from '$lib/format';

  let { data, form } = $props();
  let confirmDelete = $state(false);

  const success = $derived(
    form && 'success' in form ? form.success : data.saved && !form ? 'Versión creada.' : null,
  );
</script>

<div class="page-head row">
  <div>
    <a class="small muted" href="/admin/versiones">← Versiones</a>
    <h1>Versión {data.release.version}</h1>
    <p class="muted small">{new Intl.NumberFormat('es-ES').format(data.release.downloads)} descargas</p>
  </div>
</div>

{#if success}<div class="alert success">{success}</div>{/if}

<div class="card">
  <ReleaseForm
    initial={form && 'values' in form && form.values ? form.values : data.release}
    error={form && 'error' in form ? form.error : null}
    submitLabel="Guardar cambios"
    lockVersion
  />
</div>

{#if data.assets.length}
  <section class="card assets">
    <h3>Otros sistemas</h3>
    <p class="muted small">
      Archivos que publica el workflow de releases del launcher junto al instalador de Windows (el del formulario de
      arriba). Se cambian publicando una versión nueva.
    </p>
    <ul>
      {#each data.assets as asset (asset.kind)}
        <li>
          <strong>{PLATFORM_NAMES[asset.platform]}</strong> · {kindLabel(asset.kind)}
          <span class="muted small">
            · {asset.fileName}{#if asset.fileSize} · {formatBytes(asset.fileSize)}{/if}
            · {new Intl.NumberFormat('es-ES').format(asset.downloads)} descargas
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<section class="card danger-zone">
  <div>
    <h3>Eliminar versión</h3>
    <p class="muted small">Desaparece de Descargas y el contador se pierde. El archivo en GitHub no se toca.</p>
  </div>
  <div class="spacer"></div>
  {#if confirmDelete}
    <form method="POST" action="?/delete" use:enhance>
      <button class="danger solid">Sí, eliminar</button>
    </form>
    <button onclick={() => (confirmDelete = false)}>Cancelar</button>
  {:else}
    <button class="danger" onclick={() => (confirmDelete = true)}>Eliminar</button>
  {/if}
</section>

<style>
  .assets {
    margin-top: 16px;
  }

  .assets ul {
    margin: 10px 0 0;
    padding-left: 18px;
  }

  .alert {
    margin-bottom: 16px;
  }

  .danger-zone {
    margin-top: 16px;
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    border-color: rgba(255, 92, 108, 0.3);
  }
</style>
