<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import { i18n } from '$lib/i18n';

  // Informative: every cookie here is necessary (server/notice-cookie.ts), so there is nothing to reject.
  let closed = $state(false);
  const m = $derived(i18n.m.cookieNotice);
</script>

{#if !closed}
  <!-- data-nosnippet: search engines must not quote this as the page's description. -->
  <section aria-label={m.label} data-nosnippet>
    <form
      class="container"
      method="POST"
      action="{i18n.path('/cookies')}?/notice"
      use:enhance={() => {
        closed = true;
        // The page stays as it is: the redirect is only for browsers without JavaScript.
        return ({ result }) => {
          if (result.type !== 'redirect') closed = false;
        };
      }}
    >
      <input type="hidden" name="next" value={page.url.pathname + page.url.search} />
      <p class="small">{m.text} <a href={i18n.path('/cookies')}>{m.more}</a></p>
      <button class="primary">{m.accept}</button>
    </form>
  </section>
{/if}

<style>
  /* Last thing on the page and sticky: it stays in view and never covers the end of the page. */
  section {
    position: sticky;
    bottom: 0;
    z-index: 15;
    background: var(--surface);
    border-top: 1px solid var(--border);
  }

  form {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-top: 12px;
    padding-bottom: 12px;
  }
</style>
