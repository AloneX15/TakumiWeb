<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import Seo from '$lib/components/Seo.svelte';
  import { PLATFORM_NAMES, detectPlatform, kindLabel, shortKind, type Download, type Platform } from '$lib/downloads';
  import { formatBytes, formatDate } from '$lib/format';
  import { breadcrumbLd, softwareLd } from '$lib/seo';

  let { data } = $props();

  const PLATFORMS: Platform[] = ['windows', 'macos', 'linux'];

  /** Windows until the browser says otherwise (and when JavaScript is off). */
  let platform = $state<Platform>('windows');
  onMount(() => {
    const hint = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform;
    platform = detectPlatform(navigator.userAgent, hint ?? navigator.platform) ?? 'windows';
  });

  const latest = $derived(data.releases.find((r) => r.channel === 'stable') ?? null);
  const latestBeta = $derived(
    data.releases[0] && data.releases[0].channel === 'beta' ? data.releases[0] : null,
  );

  const filesFor = (downloads: Download[], target: Platform) => downloads.filter((d) => d.platform === target);
  /** The file to offer first for a platform in a release: its first one (AppImage before .deb on Linux). */
  const mainFor = (downloads: Download[], target: Platform) => filesFor(downloads, target)[0] ?? null;

  const ownFiles = $derived(latest ? filesFor(latest.downloads, platform) : []);
  const betaFile = $derived(latestBeta ? (mainFor(latestBeta.downloads, platform) ?? latestBeta.downloads[0]) : null);
</script>

<Seo
  title="Descargar Takumi Launcher para Windows, macOS y Linux"
  description="Descarga gratis Takumi Launcher{latest
    ? ` ${latest.version}`
    : ''} para Windows (.exe), macOS (Intel y Apple Silicon) y Linux (AppImage y .deb). Instrucciones, SHA-256 e historial de versiones."
  jsonLd={[
    ...(latest ? [softwareLd(page.url.origin, latest)] : []),
    breadcrumbLd(page.url.origin, [{ name: 'Descargas', path: '/descargas' }]),
  ]}
/>

<div class="container page">
  <div class="page-head">
    <h1>Descargar Takumi Launcher</h1>
    <p class="muted">
      Descarga Takumi Launcher para Windows, macOS o Linux. Al abrirlo te pedirá iniciar sesión con tu cuenta de Takumi.
    </p>
    <p class="small notice">
      Takumi Launcher no es un producto oficial de Minecraft. No está aprobado por Mojang ni por Microsoft ni asociado
      con ellos.
    </p>
  </div>

  {#if latest}
    <section class="card latest">
      <div>
        <span class="badge success">Última versión</span>
        <h2>Takumi Launcher {latest.version}</h2>
        <p class="muted small">Publicada el {formatDate(latest.publishedAt)}</p>
      </div>
      <div class="spacer"></div>
      <div class="dl">
        {#if ownFiles.length}
          <a class="btn primary large" href={ownFiles[0].href} data-sveltekit-reload>
            Descargar para {PLATFORM_NAMES[platform]}
          </a>
          <span class="muted small">
            {kindLabel(ownFiles[0].kind)}{#if ownFiles[0].fileSize}{' · '}{formatBytes(ownFiles[0].fileSize)}{/if}
          </span>
          {#each ownFiles.slice(1) as file (file.kind)}
            <a class="small" href={file.href} data-sveltekit-reload>o {kindLabel(file.kind)}</a>
          {/each}
        {:else}
          <p class="muted soon">Todavía no hay versión para {PLATFORM_NAMES[platform]}. Mira abajo los demás sistemas.</p>
        {/if}
        {#if latestBeta && betaFile}
          <a class="small" href={betaFile.href} data-sveltekit-reload>o prueba la beta {latestBeta.version}</a>
        {/if}
      </div>
    </section>

    <div class="platforms">
      {#each PLATFORMS as target (target)}
        {@const files = filesFor(latest.downloads, target)}
        <section class="card platform" class:current={target === platform}>
          <h3>{PLATFORM_NAMES[target]}</h3>
          {#if files.length}
            <ul class="files">
              {#each files as file (file.kind)}
                <li>
                  <a class="btn" href={file.href} data-sveltekit-reload>{kindLabel(file.kind)}</a>
                  <span class="muted small">
                    {#if file.fileSize}{formatBytes(file.fileSize)}{/if}
                    {#if file.fileName}{' · '}{file.fileName}{/if}
                  </span>
                  {#if file.sha256}<code class="hash">SHA-256: {file.sha256}</code>{/if}
                </li>
              {/each}
            </ul>
            <div class="muted small howto">
              {#if target === 'windows'}
                <p>
                  Ejecuta el instalador. El launcher aún no está firmado digitalmente: si Windows SmartScreen avisa, pulsa
                  «Más información» → «Ejecutar de todas formas».
                </p>
              {:else if target === 'macos'}
                <p>Abre el .dmg y arrastra Takumi Launcher a Aplicaciones.</p>
                <p>
                  Aún no está firmado por Apple. La primera vez, haz clic derecho sobre la app → «Abrir» → «Abrir». Si macOS
                  no lo permite, ve a Ajustes del Sistema → Privacidad y seguridad → «Abrir igualmente».
                </p>
              {:else}
                <p>
                  <strong>AppImage</strong> (funciona en casi cualquier distribución): dale permiso de ejecución (clic
                  derecho → Propiedades → «Permitir ejecutar», o <code>chmod +x</code>) y ábrelo. Si no abre, instala FUSE
                  2: <code>sudo apt install libfuse2t64</code> (Ubuntu 24.04 o más nuevo) o
                  <code>sudo apt install libfuse2</code> (22.04).
                </p>
                <p>
                  <strong>.deb</strong> (solo Ubuntu 22.04, Debian 12, Linux Mint 21 y similares): ábrelo con tu gestor de
                  software o instálalo con <code>sudo apt install ./archivo.deb</code>. En Ubuntu 24.04 o más nuevo no se
                  instala: usa el AppImage.
                </p>
              {/if}
            </div>
          {:else}
            <p class="muted small">Próximamente.</p>
          {/if}
        </section>
      {/each}
    </div>
  {:else}
    <div class="card empty">Aún no hay ninguna versión publicada. ¡Vuelve pronto!</div>
  {/if}

  {#if data.releases.length}
    <h2 class="history-title">Historial de versiones</h2>
    <div class="history">
      {#each data.releases as release (release.version)}
        {@const own = mainFor(release.downloads, platform) ?? release.downloads[0]}
        <details class="card release" open={release === data.releases[0]}>
          <summary>
            <strong>{release.version}</strong>
            {#if release.channel === 'beta'}<span class="badge warning">Beta</span>{/if}
            <span class="muted small">{formatDate(release.publishedAt)}</span>
            <span class="spacer"></span>
            <a class="btn" href={own.href} data-sveltekit-reload>Descargar</a>
          </summary>
          <div class="notes">
            {#if release.notesHtml}
              <div class="prose">{@html release.notesHtml}</div>
            {:else}
              <p class="muted">Sin notas para esta versión.</p>
            {/if}
            <p class="small files-line">
              {#each release.downloads as file, i (file.kind)}
                {#if i > 0}<span class="muted">{' · '}</span>{/if}
                <a href={file.href} data-sveltekit-reload>{PLATFORM_NAMES[file.platform]} {shortKind(file.kind)}</a>
              {/each}
            </p>
            {#if release.githubUrl}
              <p class="small"><a href={release.githubUrl} target="_blank" rel="noopener noreferrer">Ver en GitHub</a></p>
            {/if}
          </div>
        </details>
      {/each}
    </div>
  {/if}
</div>

<style>
  .page-head .notice {
    margin-top: 8px;
    font-weight: 600;
  }

  .latest {
    display: flex;
    align-items: center;
    gap: 24px;
    flex-wrap: wrap;
    padding: 28px;
    background: radial-gradient(ellipse at 100% 0%, var(--accent-soft), transparent 60%), var(--surface);
  }

  .latest h2 {
    font-size: 26px;
    margin: 10px 0 4px;
  }

  .dl {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;
  }

  .soon {
    max-width: 260px;
    margin: 0;
  }

  .platforms {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 14px;
    margin-top: 16px;
  }

  .platform h3 {
    margin: 0 0 12px;
  }

  .platform.current {
    border-color: var(--accent);
  }

  .files {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .files li {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .hash {
    font-size: 10.5px;
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .howto {
    margin-top: 14px;
    border-top: 1px solid var(--border);
    padding-top: 10px;
  }

  .howto p {
    margin: 0 0 6px;
  }

  .history-title {
    margin: 44px 0 16px;
  }

  .history {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .release {
    padding: 0;
  }

  summary {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 18px;
    cursor: pointer;
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  .notes {
    padding: 4px 18px 18px;
    border-top: 1px solid var(--border);
  }

  .notes .prose {
    font-size: 15px;
    margin-top: 14px;
  }

  .notes p.small {
    margin-top: 12px;
  }
</style>
