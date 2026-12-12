<script lang="ts">
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { DELETION_GRACE_DAYS } from '$lib/account-deletion';
  import { i18n } from '$lib/i18n';

  let { data } = $props();
  const m = $derived(i18n.m.deleted);
</script>

<svelte:head>
  <title>{m.title}</title>
</svelte:head>

<AuthCard title={m.heading} subtitle={m.subtitle}>
  <div class="stack">
    <p>
      {m.erasedOn}
      {#if data.deadline}<strong>{m.on(i18n.date(data.deadline))}</strong>{:else}{m.inDays(DELETION_GRACE_DAYS)}{/if}.
    </p>
    <p class="muted">
      {m.mistake}
      {#if data.supportEmail}
        {m.writeTo} <a href="mailto:{data.supportEmail}">{data.supportEmail}</a> {m.fromAccountEmail}
      {:else}
        {m.contactSupport}
      {/if}
    </p>
    <a class="btn" href={i18n.path('/')}>{m.home}</a>
  </div>
</AuthCard>
