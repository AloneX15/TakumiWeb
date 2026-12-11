<script lang="ts">
  import { enhance } from '$app/forms';
  import { i18n } from '$lib/i18n';
  import { LOADER_LABELS } from '$lib/instance-paths';

  let { data, form } = $props();
  const m = $derived(i18n.m.invite);
</script>

<svelte:head>
  <title>{m.title(data.instance.name)}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="container page narrow">
  <div class="card stack">
    <p class="muted small">{m.kicker}</p>
    <h1>{data.instance.name}</h1>
    <p class="muted">
      {LOADER_LABELS[data.instance.loader]}
      {data.instance.minecraftVersion}{#if data.instance.owner}&nbsp;· {m.organizedBy} <strong>{data.instance.owner}</strong>{/if}
    </p>
    {#if data.instance.description}<p class="desc">{data.instance.description}</p>{/if}

    {#if form?.error}<div class="alert error">{i18n.server(form.error)}</div>{/if}

    {#if data.member}
      <div class="alert success">{m.alreadyMember}</div>
      <a class="btn primary" href="/instancias/{data.instance.id}">{m.goToInstance}</a>
    {:else if data.problem}
      <div class="alert error">{i18n.server(data.problem)}</div>
      <p class="muted small">{m.askNewLink}</p>
    {:else}
      <p>{m.joinAs} <strong>{m.roles[data.role]}</strong>. {m.after} <em>{m.where}</em>.</p>
      <form method="POST" use:enhance>
        <button class="primary large">{m.join}</button>
      </form>
    {/if}
  </div>
</div>

<style>
  .narrow {
    max-width: 560px;
  }

  .desc {
    white-space: pre-line;
  }
</style>
