<script lang="ts">
  import { enhance } from '$app/forms';
  import InstanceForm from '$lib/components/InstanceForm.svelte';

  let { data, form } = $props();

  let preview = $state<string | null>(null);
  let uploading = $state(false);

  /** Shows the chosen file before uploading it (the server still checks and cleans it). */
  function choose(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (preview) URL.revokeObjectURL(preview);
    preview = file ? URL.createObjectURL(file) : null;
  }

  function gateConfig(key: string) {
    return JSON.stringify({ config_version: 1, api_url: data.apiOrigin, server_key: key, enabled: true }, null, 2);
  }
</script>

<section class="card">
  <InstanceForm
    values={data.instance}
    instanceId={data.instance.id}
    action="?/save"
    submitLabel="Guardar ajustes"
    error={form?.action === 'save' && 'error' in form ? form.error : null}
    success={form?.action === 'save' && 'success' in form ? form.success : null}
  />
</section>

<section class="card stack cover">
  <h3>Imagen de la instancia</h3>
  <p class="muted small">
    Se muestra en la lista de instancias de la web y en la tarjeta de la instancia en Takumi Launcher. PNG o JPG de
    hasta 2 MB; se recomienda 1280×720 (16:9). Se le quitan los metadatos (ubicación, cámara…) al subirla.
  </p>
  {#if form?.action === 'image' && 'error' in form}<div class="alert error">{form.error}</div>{/if}
  {#if form?.action === 'image' && 'success' in form}<div class="alert success">{form.success}</div>{/if}
  <div class="cover-row">
    <div class="preview" class:empty={!preview && !data.instance.imageSha}>
      {#if preview}
        <img src={preview} alt="Vista previa de la imagen nueva" />
      {:else if data.instance.imageSha}
        <img src="/instancias/{data.instance.id}/imagen?v={data.instance.imageSha}" alt="Imagen de {data.instance.name}" />
      {:else}
        <span class="muted small">Sin imagen</span>
      {/if}
    </div>
    <div class="stack">
      <form
        method="POST"
        action="?/image"
        enctype="multipart/form-data"
        class="stack"
        use:enhance={() => {
          uploading = true;
          return async ({ update }) => {
            await update();
            uploading = false;
            preview = null;
          };
        }}
      >
        <input type="file" name="image" accept="image/png,image/jpeg" required onchange={choose} />
        <div><button class="solid" disabled={uploading || !preview}>{uploading ? 'Subiendo…' : 'Guardar imagen'}</button></div>
      </form>
      {#if data.instance.imageSha}
        <form method="POST" action="?/imageRemove" use:enhance>
          <button class="ghost danger">Quitar imagen</button>
        </form>
      {/if}
    </div>
  </div>
</section>

<section class="card stack gate">
  <h3>Servidor del evento (Takumi Gate)</h3>
  <p class="muted small">
    Instala el mod <strong>Takumi Gate</strong> en el servidor de Minecraft del evento y súbelo también a la carpeta
    <code>mods/</code> de esta instancia. Con la clave, el servidor solo deja entrar a miembros que lancen desde Takumi
    Launcher con la versión publicada, avisa a los conectados cuando publicas una versión que pide reiniciar y expulsa al
    acabar el tiempo de gracia a quien siga con la anterior.
  </p>
  {#if form?.action === 'gate' && form && 'gateKey' in form}
    <div class="alert success stack">
      <span>Copia ahora la configuración del servidor: la clave no se volverá a mostrar.</span>
      <pre class="config">{gateConfig(form.gateKey ?? "")}</pre>
      <span class="small">Guárdala en <code>config/takumi_gate.json</code> del servidor y reinícialo.</span>
    </div>
  {:else if form?.action === 'gate' && form && 'success' in form}
    <div class="alert success">{form.success}</div>
  {/if}
  <p class="small">
    Estado:
    {#if data.gate.configured}<span class="badge success">Clave activa …{data.gate.hint}</span>{:else}<span class="badge"
        >Sin servidor configurado</span
      >{/if}
  </p>
  <div class="row">
    <form method="POST" action="?/gateKey" use:enhance>
      <button class="solid">{data.gate.configured ? 'Generar clave nueva' : 'Generar clave de servidor'}</button>
    </form>
    {#if data.gate.configured}
      <form method="POST" action="?/gateRevoke" use:enhance>
        <button class="danger">Revocar clave</button>
      </form>
    {/if}
  </div>
  {#if data.gate.configured}
    <p class="muted small">Generar una clave nueva invalida la anterior: actualiza también el servidor.</p>
  {/if}
</section>

{#if data.isOwner}
  <section class="card danger-zone stack">
    <h3>Eliminar instancia</h3>
    <p class="muted small">
      Se borran sus archivos, versiones, miembros e invitaciones. Los jugadores dejarán de verla en el launcher. No se
      puede deshacer.
    </p>
    {#if form?.action === 'delete' && 'error' in form}<div class="alert error">{form.error}</div>{/if}
    <form method="POST" action="?/delete" class="row" use:enhance>
      <input name="confirm" placeholder="Escribe «{data.instance.name}» para confirmar" class="confirm" autocomplete="off" />
      <button class="danger solid">Eliminar para siempre</button>
    </form>
  </section>
{/if}

<style>
  .gate,
  .cover {
    margin-top: 16px;
  }

  .cover-row {
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .preview {
    width: 320px;
    max-width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--border);
    display: grid;
    place-items: center;
    background: var(--surface-2);
  }

  .preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .config {
    user-select: all;
    white-space: pre-wrap;
    word-break: break-all;
    margin: 0;
  }

  .danger-zone {
    margin-top: 16px;
    border-color: rgba(255, 92, 108, 0.3);
  }

  .confirm {
    flex: 1;
    min-width: 240px;
  }
</style>
