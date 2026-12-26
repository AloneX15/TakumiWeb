<script lang="ts">
  import { i18n } from '$lib/i18n';

  const m = $derived(i18n.m.guides);
</script>

<div class="card cta">
  <p><strong>Takumi Launcher</strong> {m.cta}</p>
  <a class="btn primary" href={i18n.path('/descargas')}>{m.ctaButton}</a>
</div>

<style>
  .cta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-top: 36px;
  }
</style>
