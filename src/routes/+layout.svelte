<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  import CookieNotice from '$lib/components/CookieNotice.svelte';
  import Logo from '$lib/components/Logo.svelte';
  import { LOCALES, LOCALE_NAMES, MESSAGES, i18n, localizePath, stripLocale } from '$lib/i18n';
  import { LEGAL_PAGES, contactEmail } from '$lib/legal';
  import { GITHUB_URL } from '$lib/seo';

  let { data, children } = $props();

  const m = $derived(i18n.m);
  const contact = $derived(contactEmail(page.url.hostname));
  const NAV = $derived([
    { href: i18n.path('/noticias'), label: m.nav.news },
    { href: i18n.path('/descargas'), label: m.nav.downloads },
    // Only in the footer on phones: there is no room for a third link.
    { href: i18n.path('/guias'), label: m.nav.guides, wideOnly: true },
  ]);
  /** The same page in the other languages. A full load, so the whole document changes language. */
  const languages = $derived(
    LOCALES.filter((locale) => locale !== i18n.locale).map((locale) => ({
      locale,
      name: LOCALE_NAMES[locale],
      href: localizePath(stripLocale(page.url.pathname) + page.url.search, locale),
    })),
  );

  let menuOpen = $state(false);
  const staff = $derived(data.user && data.user.role !== 'user');

  $effect(() => {
    void page.url.pathname;
    menuOpen = false;
  });
</script>

<svelte:head>
  <!-- Public pages add their description, canonical URL and previews with <Seo>. -->
  <title>Takumi Launcher</title>
  <!-- Posts are written in Spanish, so there is one feed. -->
  <link rel="alternate" type="application/rss+xml" title={m.meta.rssTitle} href="/noticias/rss.xml" />
</svelte:head>

<header>
  <div class="container bar">
    <a class="brand" href={i18n.path('/')}>
      <Logo size={34} />
      <span>
        <span class="name">TAKUMI</span>
        <span class="sub">Launcher</span>
      </span>
    </a>

    <nav class="links">
      {#each NAV as item (item.href)}
        <a href={item.href} class:current={page.url.pathname.startsWith(item.href)} class:hide-xs={item.wideOnly}>{item.label}</a>
      {/each}
    </nav>

    <div class="spacer"></div>

    {#each languages as language (language.locale)}
      <a
        class="language hide-xs"
        href={language.href}
        hreflang={language.locale}
        lang={language.locale}
        title={language.name}
        data-sveltekit-reload>{language.locale.toUpperCase()}</a
      >
    {/each}

    {#if data.user}
      <div class="user">
        <button class="ghost who" onclick={() => (menuOpen = !menuOpen)} aria-expanded={menuOpen}>
          <span class="avatar">{data.user.username[0].toUpperCase()}</span>
          <span class="uname">{data.user.username}</span>
        </button>
        {#if menuOpen}
          <div class="menu card">
            <a href={i18n.path('/cuenta')}>{m.nav.account}</a>
            <!-- Private instances and the admin panel are in Spanish only for now. -->
            <a href="/instancias">{m.nav.instances}</a>
            {#if staff}<a href="/admin">{m.nav.admin}</a>{/if}
            <form method="POST" action={i18n.path('/logout')}>
              <button class="ghost">{m.nav.signOut}</button>
            </form>
          </div>
        {/if}
      </div>
    {:else}
      <a class="btn ghost" href={i18n.path('/login')}>{m.nav.signIn}</a>
      <a class="btn primary hide-xs" href={i18n.path('/registro')}>{m.nav.signUp}</a>
    {/if}
  </div>
</header>

<main>
  {@render children()}
</main>

<footer>
  <div class="container foot">
    <div class="row">
      <Logo size={22} />
      <span class="muted small">{m.footer.copyright(new Date().getFullYear())}</span>
    </div>
    <div class="spacer"></div>
    <nav class="row small">
      <a href={i18n.path('/noticias')}>{m.nav.news}</a>
      <a href={i18n.path('/descargas')}>{m.nav.downloads}</a>
      <a href={i18n.path('/guias')}>{m.nav.guides}</a>
      <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
      {#each languages as language (language.locale)}
        <a href={language.href} hreflang={language.locale} lang={language.locale} data-sveltekit-reload>{language.name}</a>
      {/each}
    </nav>
  </div>
  <!-- The notice the Minecraft Usage Guidelines ask for: not official, who is responsible and a contact. -->
  <div class="container legal small">
    <p class="disclaimer">{m.footer.disclaimer}</p>
    {#if m.footer.showEnglishNotice}
      <p class="muted" lang="en">{MESSAGES.en.footer.disclaimer}</p>
    {/if}
    <p class="muted">
      {m.footer.publisher}
      <a href="mailto:{contact}">{contact}</a>
    </p>
    <nav class="row" aria-label={m.footer.legalLabel}>
      {#each LEGAL_PAGES as legal (legal)}
        <a href={i18n.path(`/${legal}`)}>{m.footer.legal[legal]}</a>
      {/each}
    </nav>
  </div>
</footer>

{#if data.cookieNotice}<CookieNotice />{/if}

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 20;
    background: rgba(13, 13, 17, 0.85);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--border);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 18px;
    height: 64px;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text);
  }

  .brand:hover {
    text-decoration: none;
  }

  .brand > span {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }

  .name {
    font-weight: 750;
    letter-spacing: 0.14em;
  }

  .sub {
    font-size: 12px;
    color: var(--muted);
  }

  .links {
    display: flex;
    gap: 4px;
    margin-left: 12px;
  }

  .links a {
    color: var(--muted);
    padding: 6px 12px;
    border-radius: 8px;
    font-weight: 500;
  }

  .links a:hover {
    color: var(--text);
    text-decoration: none;
    background: var(--surface-2);
  }

  .language {
    color: var(--muted);
    font-size: 13px;
    font-weight: 600;
    padding: 6px 8px;
    border-radius: 8px;
  }

  .language:hover {
    color: var(--text);
    text-decoration: none;
    background: var(--surface-2);
  }

  .links a.current {
    color: var(--text);
    background: var(--accent-soft);
  }

  .user {
    position: relative;
  }

  .who {
    padding: 5px 10px 5px 5px;
  }

  .avatar {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    background: var(--accent);
    color: #fff;
    display: grid;
    place-items: center;
    font-weight: 700;
  }

  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 8px);
    min-width: 220px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  }

  .menu a,
  .menu button {
    display: block;
    width: 100%;
    text-align: left;
    padding: 9px 12px;
    border-radius: 6px;
    color: var(--text);
    font-weight: 500;
  }

  .menu a:hover {
    background: var(--surface-2);
    text-decoration: none;
  }

  main {
    min-height: calc(100vh - 64px - 140px);
  }

  footer {
    border-top: 1px solid var(--border);
    padding: 28px 0 32px;
    margin-top: 40px;
  }

  .foot {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .foot nav {
    gap: 18px;
  }

  .foot nav a {
    color: var(--muted);
  }

  .legal {
    margin-top: 16px;
  }

  .legal p {
    margin: 0 0 4px;
  }

  .legal nav {
    gap: 6px 18px;
    margin-top: 10px;
  }

  .legal nav a {
    color: var(--muted);
  }

  .disclaimer {
    color: var(--text);
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  @media (max-width: 640px) {
    .bar {
      gap: 8px;
    }

    .links {
      margin-left: 0;
    }

    .links a {
      padding: 6px 8px;
    }

    .brand > span,
    .uname,
    .hide-xs {
      display: none;
    }
  }
</style>
