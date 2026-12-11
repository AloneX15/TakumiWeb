<script lang="ts">
  let { guide }: { guide: { slug: string; title: string; description: string } } = $props();
</script>

<a class="guide card" href="/guias/{guide.slug}">
  <h3>{guide.title}</h3>
  <p class="muted">{guide.description}</p>
</a>

<style>
  .guide {
    display: block;
    height: 100%;
    color: var(--text);
    transition: border-color 0.15s;
  }

  .guide:hover {
    text-decoration: none;
    border-color: var(--accent);
  }

  h3 {
    line-height: 1.35;
  }

  p {
    margin-top: 6px;
    font-size: 14px;
  }
</style>
