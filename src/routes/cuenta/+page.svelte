<script lang="ts">
  import { enhance } from '$app/forms';
  import { DELETION_GRACE_DAYS } from '$lib/account-deletion';
  import SkinCard from '$lib/components/SkinCard.svelte';
  import { i18n } from '$lib/i18n';

  let { data, form } = $props();
  const user = $derived(data.user!);
  const m = $derived(i18n.m.account);
  const names = (list: { name: string }[]) =>
    list.map((i) => (i18n.locale === 'es' ? `«${i.name}»` : `“${i.name}”`)).join(', ');
  // Stays open after a failed attempt so the error is visible.
  let confirming = $state(false);
  $effect(() => {
    if (form?.action === 'delete') confirming = true;
  });

  function message(action: string) {
    if (form?.action !== action) return null;
    return 'error' in form && form.error
      ? { kind: 'error', text: i18n.server(form.error) }
      : { kind: 'success', text: 'success' in form ? i18n.server(form.success ?? '') : '' };
  }

  function deviceName(label: string | null, kind: string) {
    if (kind === 'launcher') return label || 'Takumi Launcher';
    if (!label) return m.browser;
    const browser = /Edg\//.test(label)
      ? 'Edge'
      : /Firefox\//.test(label)
        ? 'Firefox'
        : /Chrome\//.test(label)
          ? 'Chrome'
          : /Safari\//.test(label)
            ? 'Safari'
            : m.browser;
    const os = /Windows/.test(label) ? 'Windows' : /Mac OS/.test(label) ? 'macOS' : /Android/.test(label) ? 'Android' : /Linux/.test(label) ? 'Linux' : /iPhone|iPad/.test(label) ? 'iOS' : '';
    return os ? m.browserOn(browser, os) : browser;
  }
</script>

<svelte:head>
  <title>{m.title}</title>
</svelte:head>

<div class="container page narrow">
  {#if data.welcome}
    <div class="card welcome">
      <h2>{m.welcome(user.username)}</h2>
      <p class="muted">{m.welcomeText}</p>
      <a class="btn primary" href={i18n.path('/descargas')}>{m.goToDownloads}</a>
    </div>
  {/if}

  <div class="page-head">
    <h1>{m.heading}</h1>
  </div>

  <section class="card profile">
    <div class="avatar">{user.username[0].toUpperCase()}</div>
    <div>
      <h2>{user.username}</h2>
      <p class="muted small">{user.email}</p>
      <p class="muted small">
        {m.offlineName} <strong>{user.username}</strong>. {m.offlineNameEnd}
      </p>
    </div>
    <div class="spacer"></div>
    <div class="meta small muted">
      <span class="badge" class:accent={user.role !== 'user'}>{i18n.m.labels.role[user.role]}</span>
      <span>{m.memberSince(i18n.date(data.profile?.createdAt))}</span>
    </div>
  </section>

  <div class="grid-2">
    <section class="card">
      <h3>
        {m.email}
        {#if data.profile?.emailVerifiedAt}
          <span class="badge success">{m.emailVerified}</span>
        {:else if data.emailEnabled}
          <span class="badge">{m.emailUnverified}</span>
        {/if}
      </h3>
      {#if data.emailEnabled && !data.profile?.emailVerifiedAt}
        <form method="POST" action="?/verifyEmail" class="verify" use:enhance>
          <p class="muted small">{m.verifyEmailText}</p>
          <button>{m.sendVerification}</button>
        </form>
      {/if}
      <form method="POST" action="?/email" class="stack" use:enhance={() => ({ update }) => update({ reset: false })}>
        {#if message('email')}<div class="alert {message('email')?.kind}">{message('email')?.text}</div>{/if}
        <label class="field">
          <span>{m.newEmail}</span>
          <input name="email" type="email" value={user.email} required />
        </label>
        <label class="field">
          <span>{m.currentPassword}</span>
          <input name="password" type="password" autocomplete="current-password" required />
        </label>
        <button>{m.saveEmail}</button>
      </form>
    </section>

    <section class="card">
      <h3>{m.passwordTitle}</h3>
      <form method="POST" action="?/password" class="stack" use:enhance>
        {#if message('password')}<div class="alert {message('password')?.kind}">{message('password')?.text}</div>{/if}
        <label class="field">
          <span>{m.currentPassword}</span>
          <input name="current" type="password" autocomplete="current-password" required />
        </label>
        <label class="field">
          <span>{m.newPassword}</span>
          <input name="new" type="password" autocomplete="new-password" minlength="8" required />
        </label>
        <label class="field">
          <span>{m.repeatPassword}</span>
          <input name="confirm" type="password" autocomplete="new-password" minlength="8" required />
        </label>
        <button>{m.changePassword}</button>
      </form>
    </section>
  </div>

  <section class="card two-factor">
    <div>
      <h3>
        {m.twoFactor}
        {#if data.twoFactor}<span class="badge success">{m.on}</span>{:else}<span class="badge">{m.off}</span>{/if}
      </h3>
      <p class="muted small">
        {#if data.twoFactor}
          {m.twoFactorOn}
        {:else if user.role !== 'user'}
          {m.twoFactorRequired}
        {:else}
          {m.twoFactorOff}
        {/if}
      </p>
    </div>
    <a class="btn" class:primary={!data.twoFactor} href={i18n.path('/cuenta/dos-pasos')}>{data.twoFactor ? m.manage : m.enable}</a>
  </section>

  <SkinCard initial={data.skin} accounts={data.minecraftAccounts} notice={message('skin')} />

  <section class="card sessions">
    <div class="row">
      <div>
        <h3>{m.sessions}</h3>
        <p class="muted small">{m.sessionsIntro}</p>
      </div>
      <div class="spacer"></div>
      {#if data.sessions.length > 1}
        <form method="POST" action="?/revokeOthers" use:enhance>
          <button class="danger">{m.closeOthers}</button>
        </form>
      {/if}
    </div>
    {#if message('sessions')}<div class="alert {message('sessions')?.kind}">{message('sessions')?.text}</div>{/if}
    <ul>
      {#each data.sessions as session (session.id)}
        <li class="row">
          <span class="badge" class:accent={session.kind === 'launcher'}>
            {session.kind === 'launcher' ? 'Launcher' : 'Web'}
          </span>
          <div>
            <div>{deviceName(session.label, session.kind)}</div>
            <div class="muted small">{m.lastUsed(i18n.dateTime(session.lastUsedAt))}</div>
          </div>
          <div class="spacer"></div>
          {#if session.current}
            <span class="badge success">{m.thisSession}</span>
          {:else}
            <form method="POST" action="?/revoke" use:enhance>
              <input type="hidden" name="id" value={session.id} />
              <button class="ghost danger">{m.close}</button>
            </form>
          {/if}
        </li>
      {/each}
    </ul>
  </section>

  <section class="card danger-zone">
    <h3>{m.deleteTitle}</h3>
    <p class="muted small">
      {m.deleteText(DELETION_GRACE_DAYS)} <strong>{user.username}</strong> {m.deleteTextEnd}
    </p>
    {#if data.owned.shared.length}
      <div class="alert error">
        {m.soleOwner(names(data.owned.shared))}
      </div>
    {:else}
      {#if data.owned.solo.length}
        <p class="muted small">
          {m.alsoDeleted(names(data.owned.solo))}
        </p>
      {/if}
      {#if !confirming}
        <button class="danger" onclick={() => (confirming = true)}>{m.wantToDelete}</button>
      {:else}
        <form method="POST" action="?/deleteAccount" class="stack" use:enhance>
          {#if message('delete')}<div class="alert {message('delete')?.kind}">{message('delete')?.text}</div>{/if}
          <label class="field">
            <span>{m.confirmName} (<strong>{user.username}</strong>) {m.confirmNameEnd}</span>
            <input name="confirm" autocomplete="off" spellcheck="false" required />
          </label>
          <label class="field">
            <span>{m.password}</span>
            <input name="password" type="password" autocomplete="current-password" required />
          </label>
          <div class="row">
            <button class="danger">{m.deleteButton}</button>
            <button type="button" class="ghost" onclick={() => (confirming = false)}>{m.cancel}</button>
          </div>
        </form>
      {/if}
    {/if}
  </section>
</div>

<style>
  .verify {
    margin-bottom: 18px;
  }

  .verify p {
    margin-bottom: 10px;
  }

  .narrow {
    max-width: 900px;
  }

  .welcome {
    margin-bottom: 28px;
    border-color: var(--accent);
    background: radial-gradient(ellipse at 100% 0%, var(--accent-soft), transparent 60%), var(--surface);
  }

  .welcome p {
    margin: 6px 0 16px;
  }

  .profile {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }

  .avatar {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    background: linear-gradient(145deg, var(--accent-hover), var(--accent-deep));
    color: #fff;
    display: grid;
    place-items: center;
    font-size: 24px;
    font-weight: 800;
  }

  .meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
  }

  section h3 {
    margin-bottom: 14px;
  }

  .sessions {
    margin-top: 16px;
  }

  .two-factor {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin: 16px 0;
  }

  .two-factor h3 {
    margin-bottom: 4px;
  }

  .sessions h3 {
    margin-bottom: 2px;
  }

  .sessions .alert {
    margin-top: 14px;
  }

  .danger-zone {
    margin-top: 16px;
    border-color: var(--danger);
  }

  .danger-zone p,
  .danger-zone .alert {
    margin-bottom: 14px;
  }

  ul {
    list-style: none;
    padding: 0;
    margin-top: 14px;
  }

  li {
    padding: 12px 0;
    border-top: 1px solid var(--border);
    flex-wrap: nowrap;
  }
</style>
