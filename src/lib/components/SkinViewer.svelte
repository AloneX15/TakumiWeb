<script lang="ts">
  import { i18n } from '$lib/i18n';
  import { onMount } from 'svelte';

  /** 3D preview of a skin and cape (skinview3d). */
  let {
    skin = null,
    cape = null,
    model = 'classic',
    width = 220,
    height = 300,
  }: { skin?: string | null; cape?: string | null; model?: 'classic' | 'slim'; width?: number; height?: number } = $props();

  let canvas: HTMLCanvasElement;
  let viewer: import('skinview3d').SkinViewer | null = null;
  let failed = $state(false);

  onMount(() => {
    let disposed = false;
    import('skinview3d')
      .then((skinview3d) => {
        if (disposed) return;
        viewer = new skinview3d.SkinViewer({ canvas, width, height });
        viewer.autoRotate = true;
        viewer.autoRotateSpeed = 0.6;
        viewer.animation = new skinview3d.WalkingAnimation();
        viewer.animation.speed = 0.6;
        apply();
      })
      .catch(() => (failed = true));
    return () => {
      disposed = true;
      viewer?.dispose();
      viewer = null;
    };
  });

  function apply() {
    if (!viewer) return;
    const modelType = model === 'slim' ? 'slim' : 'default';
    // A texture that cannot be loaded (expired session, taken down by an admin) falls back to the default look.
    if (skin) viewer.loadSkin(skin, { model: modelType })?.catch(() => viewer?.loadSkin(null));
    else viewer.loadSkin(null);
    if (cape) viewer.loadCape(cape)?.catch(() => viewer?.loadCape(null));
    else viewer.loadCape(null);
  }

  $effect(() => {
    // Re-run when any input changes.
    void skin;
    void cape;
    void model;
    apply();
  });
</script>

<div class="viewer" style:width="{width}px" style:height="{height}px">
  <canvas bind:this={canvas} aria-label={i18n.m.skin.viewer}></canvas>
  {#if failed}
    <p class="muted small">No se puede mostrar la vista previa en este navegador.</p>
  {:else if !skin}
    <p class="muted small">Sin skin de Takumi: en el juego se ve la tuya de siempre.</p>
  {/if}
</div>

<style>
  .viewer {
    position: relative;
    border-radius: 12px;
    background: radial-gradient(ellipse at 50% 30%, var(--accent-soft), transparent 70%);
  }

  canvas {
    display: block;
  }

  p {
    position: absolute;
    inset: auto 8px 8px;
    text-align: center;
  }
</style>
