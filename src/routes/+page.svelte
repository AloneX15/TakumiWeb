<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import GuideCard from '$lib/components/GuideCard.svelte';
  import Logo from '$lib/components/Logo.svelte';
  import PostCard from '$lib/components/PostCard.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { PLATFORM_NAMES, detectPlatform, type Platform } from '$lib/downloads';
  import { formatBytes, formatDate } from '$lib/format';
  import { SITE_DESCRIPTION, faqLd, organizationLd, softwareLd, websiteLd } from '$lib/seo';

  let { data } = $props();
  /** Windows until the browser says otherwise (and when JavaScript is off). */
  let platform = $state<Platform>('windows');
  /** The visitor's file, or null when this release has none for their system (they go to /descargas). */
  const ownFile = $derived(data.release?.downloads.find((d) => d.platform === platform) ?? null);
  let home: HTMLDivElement;
  let sceneHost: HTMLDivElement;

  onMount(() => {
    const hint = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform;
    platform = detectPlatform(navigator.userAgent, hint ?? navigator.platform) ?? 'windows';
    let disposed = false;
    let cleanup = () => {};
    // Keep animation libraries out of the server render and load them on demand.
    async function animate() {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([
        import('gsap'), import('gsap/ScrollTrigger'),
      ]);
      if (disposed) return;
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      cleanup = () => media.revert();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const intro = gsap.timeline({ defaults: { duration: 0.85, ease: 'power3.out' } });
        intro.from('.copy > *', { y: 28, autoAlpha: 0, stagger: 0.1 })
          .from('.fox', { scale: 0.8, rotation: -9, autoAlpha: 0, duration: 1.3 }, 0.15)
          .from('.orbit-ring', { scale: 0.7, autoAlpha: 0, stagger: 0.15 }, 0.3);
        gsap.to('.art-depth', {
          y: 110, rotation: 8, ease: 'none',
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1.2 },
        });
        gsap.to('.glow', { scale: 1.3, opacity: 0.4, duration: 3, repeat: -1, yoyo: true, ease: 'sine.inOut' });
        gsap.utils.toArray<HTMLElement>('[data-reveal]', home).forEach((element) => {
          gsap.from(element, {
            y: 36, autoAlpha: 0, duration: 0.8, ease: 'power3.out',
            scrollTrigger: { trigger: element, start: 'top 94%', once: true },
          });
        });
        gsap.fromTo('.scroll-progress', { scaleX: 0 }, {
          scaleX: 1, ease: 'none',
          scrollTrigger: { trigger: home, start: 'top top', end: 'bottom bottom', scrub: 0.3 },
        });
      }, home);
      media.add('(min-width: 821px) and (prefers-reduced-motion: no-preference)', () => {
        const progress = { value: 0 };
        let active = true;
        let destroy = () => {};
        // Three.js is only needed for the desktop hero, which is hidden on mobile: phones never download it.
        import('$lib/components/hero-scene')
          .then(({ createHeroScene }) => {
            if (active) destroy = createHeroScene(sceneHost, progress);
          })
          .catch((error) => console.warn('No se pudo cargar la escena', error));
        gsap.to(progress, {
          value: 1, ease: 'none',
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1 },
        });
        return () => { active = false; destroy(); };
      }, home);
    }
    void animate().catch((error) => console.warn('No se pudieron cargar las animaciones', error));
    return () => { disposed = true; cleanup(); };
  });

  const FEATURES = [
    {
      title: 'Instancias independientes',
      text: 'Cada instancia con sus mundos, mods, memoria, Java y argumentos propios. Duplícalas en un clic.',
    },
    {
      title: 'Todos los loaders',
      text: 'Vanilla (incluidas las versiones antiguas), Fabric, Quilt, Forge y NeoForge.',
    },
    {
      title: 'Mods de Modrinth',
      text: 'Busca e instala mods, resource packs y shaders con sus dependencias. Actualízalos desde el launcher.',
    },
    {
      title: 'Modpacks',
      text: 'Instala modpacks de Modrinth desde el buscador integrado o importa un archivo .mrpack.',
    },
    {
      title: 'Java automático',
      text: 'Descarga el Java exacto que necesita cada versión. Sin instalar nada a mano.',
    },
    {
      title: 'Rápido y seguro',
      text: 'Hecho en Rust. Descargas en paralelo verificadas y credenciales guardadas en el sistema.',
    },
  ];

  const STEPS = [
    { title: 'Crea tu cuenta', text: 'Regístrate gratis en esta web. Es la cuenta con la que entras en el launcher.' },
    { title: 'Descarga el launcher', text: 'Instálalo en Windows, macOS o Linux e inicia sesión.' },
    { title: 'Crea una instancia y juega', text: 'Elige versión y cargador de mods, o instala un modpack, y pulsa Jugar.' },
  ];

  const FAQ = [
    {
      question: '¿Takumi Launcher es gratis?',
      answer:
        'Sí. El launcher y la cuenta de Takumi son gratuitos. Minecraft es un juego de Mojang y Microsoft, y se compra aparte en su web oficial.',
    },
    {
      question: '¿En qué sistemas funciona?',
      answer:
        'En Windows, en macOS (Intel y Apple Silicon) y en Linux, con un AppImage para casi cualquier distribución y un paquete .deb.',
    },
    {
      question: '¿Qué versiones y cargadores de mods admite?',
      answer:
        'Todas las versiones de Minecraft: Java Edition que publica Mojang, incluidas las antiguas y las snapshots, con Fabric, Quilt, Forge y NeoForge en las versiones en las que existan.',
    },
    {
      question: '¿Puedo instalar modpacks?',
      answer:
        'Sí, los de Modrinth: desde el buscador del launcher o con un archivo .mrpack. Los modpacks de CurseForge todavía no son compatibles.',
    },
    {
      question: '¿Tengo que instalar Java?',
      answer: 'No. El launcher descarga el Java que necesita cada versión de Minecraft y lo usa solo para esa versión.',
    },
    {
      question: '¿Es un producto oficial de Minecraft?',
      answer:
        'No. Takumi Launcher lo publica TakumiStudios. No está aprobado por Mojang ni por Microsoft ni asociado con ellos.',
    },
  ];

  const origin = $derived(page.url.origin);
</script>

<Seo
  title="Takumi Launcher: launcher de Minecraft con mods y modpacks"
  description={SITE_DESCRIPTION}
  path="/"
  jsonLd={[
    websiteLd(origin),
    organizationLd(origin),
    ...(data.release ? [softwareLd(origin, data.release)] : []),
    faqLd(FAQ),
  ]}
/>

<div class="home" bind:this={home}>
<div class="scroll-progress" aria-hidden="true"></div>
<section class="hero">
  <div class="container hero-inner">
    <div class="copy">
      <span class="badge accent">Launcher de Minecraft</span>
      <h1>Juega a Minecraft a tu manera, <span class="hl">sin complicaciones.</span></h1>
      <p class="lead muted">
        Takumi Launcher instala versiones, loaders, mods y modpacks por ti. Rápido, ligero y pensado para que solo
        tengas que darle a jugar.
      </p>
      <div class="row actions">
        {#if data.release}
          {#if ownFile}
            <a class="btn primary large" href={ownFile.href} data-sveltekit-reload>
              Descargar para {PLATFORM_NAMES[platform]}
            </a>
          {:else}
            <a class="btn primary large" href="/descargas">Descargas</a>
          {/if}
          <span class="muted small">
            v{data.release.version} · {formatDate(data.release.publishedAt)}
            {#if ownFile?.fileSize}· {formatBytes(ownFile.fileSize)}{/if}
            · <a href="/descargas">Otros sistemas</a>
          </span>
        {:else}
          <a class="btn primary large" href="/descargas">Descargas</a>
          <span class="muted small">Muy pronto disponible.</span>
        {/if}
      </div>
      <p class="muted small account-hint">
        Necesitas una cuenta de Takumi para usar el launcher. <a href="/registro">Crea la tuya gratis</a>.
      </p>
    </div>
    <div class="art" aria-hidden="true">
      <div class="scene" bind:this={sceneHost}></div>
      <div class="art-depth">
      <div class="glow"></div>
      <div class="orbit-ring"></div>
      <div class="orbit-ring secondary"></div>
      <div class="fox"><Logo size={260} /></div>
      </div>
    </div>
  </div>
</section>

<section class="container block">
  <h2 data-reveal>Un launcher de Minecraft con todo incluido</h2>
  <div class="features">
  {#each FEATURES as feature, index}
    <div class="feature-reveal" data-reveal>
    <div class="card feature">
      <span class="feature-number" aria-hidden="true">0{index + 1}</span>
      <h3>{feature.title}</h3>
      <p class="muted">{feature.text}</p>
    </div>
    </div>
  {/each}
  </div>
</section>

<section class="container block">
  <h2 data-reveal>Empieza a jugar en tres pasos</h2>
  <ol class="steps">
    {#each STEPS as step, index}
      <li data-reveal>
        <span class="step-number" aria-hidden="true">{index + 1}</span>
        <div>
          <h3>{step.title}</h3>
          <p class="muted">{step.text}</p>
        </div>
      </li>
    {/each}
  </ol>
</section>

<section class="container block">
  <div class="row head" data-reveal>
    <h2>Guías de Minecraft</h2>
    <div class="spacer"></div>
    <a href="/guias">Ver todas las guías →</a>
  </div>
  <div class="guides">
    {#each data.guides as guide (guide.slug)}
      <div data-reveal><GuideCard {guide} /></div>
    {/each}
  </div>
</section>

<section class="container block">
  <div class="row head" data-reveal>
    <h2>Últimas noticias</h2>
    <div class="spacer"></div>
    <a href="/noticias">Ver todas las noticias →</a>
  </div>
  {#if data.posts.length}
    <div class="posts">
      {#each data.posts as post (post.id)}
        <div data-reveal><PostCard {post} /></div>
      {/each}
    </div>
  {:else}
    <div class="card empty" data-reveal>Todavía no hay noticias publicadas.</div>
  {/if}
</section>

<section class="container block">
  <h2 data-reveal>Preguntas frecuentes</h2>
  <div class="faq">
    {#each FAQ as item}
      <details class="card">
        <summary>{item.question}</summary>
        <p class="muted">{item.answer}</p>
      </details>
    {/each}
  </div>
</section>
</div>

<style>
  .home { overflow: clip; }
  .scroll-progress {
    position: fixed;
    top: 64px;
    left: 0;
    width: 100%;
    height: 2px;
    background: linear-gradient(90deg, var(--accent-deep), var(--accent-hover));
    transform: scaleX(0);
    transform-origin: left;
    z-index: 21;
    pointer-events: none;
  }
  .scene { position: absolute; inset: -70px; pointer-events: none; }
  .scene :global(canvas) { display: block; }
  .art-depth { position: relative; display: grid; place-items: center; width: 100%; height: 360px; }
  .fox { position: relative; filter: drop-shadow(0 20px 35px rgba(220, 20, 60, 0.2)); }
  .orbit-ring {
    position: absolute;
    width: 340px;
    height: 340px;
    border: 1px solid rgba(240, 42, 82, 0.25);
    border-radius: 50%;
    transform: rotateX(55deg) rotate(-25deg);
  }
  .orbit-ring.secondary { width: 420px; height: 420px; transform: rotateY(55deg) rotate(30deg); opacity: 0.5; }
  .feature-reveal { min-width: 0; }
  .feature { position: relative; height: 100%; overflow: hidden; }
  .feature-number { display: block; margin-bottom: 18px; color: var(--accent-hover); font: 12px monospace; letter-spacing: 0.15em; }
  @media (prefers-reduced-motion: no-preference) {
    .feature { transition: border-color 0.3s, background 0.3s, transform 0.3s, box-shadow 0.3s; }
    .feature:hover { transform: translateY(-6px); border-color: var(--accent-deep); background: linear-gradient(145deg, var(--surface), var(--accent-soft)); box-shadow: 0 18px 36px #0003; }
    .actions .btn { transition: transform 0.25s, box-shadow 0.25s; }
    .actions .btn:hover { transform: translateY(-3px); box-shadow: 0 8px 30px var(--accent-soft); }
  }
  .hero {
    position: relative;
    overflow: hidden;
    border-bottom: 1px solid var(--border);
    background: radial-gradient(ellipse at 75% 30%, var(--accent-soft), transparent 55%);
  }

  .hero-inner {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    align-items: center;
    gap: 40px;
    padding-top: 72px;
    padding-bottom: 72px;
  }

  h1 {
    font-size: clamp(32px, 5vw, 50px);
    margin: 16px 0;
  }

  .hl {
    background: linear-gradient(90deg, var(--accent-hover), var(--accent));
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }

  .lead {
    font-size: 18px;
    max-width: 540px;
  }

  .actions {
    margin-top: 28px;
    gap: 16px;
  }

  .account-hint {
    margin-top: 18px;
  }

  .art {
    position: relative;
    display: grid;
    place-items: center;
  }

  .glow {
    position: absolute;
    width: 320px;
    height: 320px;
    border-radius: 50%;
    background: var(--accent);
    filter: blur(110px);
    opacity: 0.25;
  }

  .features {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 16px;
  }

  .feature h3 {
    margin-bottom: 6px;
  }

  .feature p {
    font-size: 14px;
  }

  .block {
    padding-top: 56px;
  }

  .block > h2 {
    margin-bottom: 18px;
  }

  .block h2 {
    font-size: 24px;
  }

  .steps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 24px;
    list-style: none;
    padding: 0;
  }

  .steps li {
    display: flex;
    gap: 14px;
  }

  .step-number {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--accent-hover);
    font-weight: 700;
  }

  .steps p {
    margin-top: 4px;
    font-size: 14px;
  }

  .guides {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 16px;
  }

  .faq {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .faq details {
    padding: 0;
  }

  .faq summary {
    padding: 14px 18px;
    cursor: pointer;
    font-weight: 600;
  }

  .faq p {
    padding: 0 18px 16px;
  }

  .head {
    margin-bottom: 18px;
  }

  .posts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 18px;
  }

  @media (max-width: 820px) {
    .hero-inner {
      grid-template-columns: 1fr;
      padding-top: 48px;
      padding-bottom: 48px;
    }

    .art {
      display: none;
    }
  }
</style>
