<script lang="ts">
  import { i18n } from '$lib/i18n';

  /** `url` is the absolute canonical URL. Plain links: nothing is loaded from other sites until one is clicked. */
  let { url, title }: { url: string; title: string } = $props();

  const m = $derived(i18n.m.share);
  const text = $derived(encodeURIComponent(title));
  const link = $derived(encodeURIComponent(url));
  const targets = $derived([
    { name: 'WhatsApp', href: `https://wa.me/?text=${text}%20${link}` },
    { name: 'X', href: `https://x.com/intent/post?text=${text}&url=${link}` },
    { name: 'Reddit', href: `https://www.reddit.com/submit?title=${text}&url=${link}` },
  ]);

  let status = $state<'idle' | 'copied' | 'failed'>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      status = 'copied';
    } catch {
      status = 'failed';
    }
    clearTimeout(timer);
    timer = setTimeout(() => (status = 'idle'), 3000);
  }

  $effect(() => () => clearTimeout(timer));
</script>

<div class="row share">
  <span class="muted small">{m.label}</span>
  <button class="btn" type="button" onclick={copy}>{m.copy}</button>
  {#each targets as target (target.name)}
    <a class="btn" href={target.href} target="_blank" rel="noopener noreferrer" aria-label={m.on(target.name)}>{target.name}</a>
  {/each}
  <span class="small" role="status">{status === 'copied' ? m.copied : status === 'failed' ? m.failed : ''}</span>
</div>

<style>
  .share {
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 32px;
  }
</style>
