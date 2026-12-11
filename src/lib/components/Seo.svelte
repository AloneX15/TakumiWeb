<script lang="ts">
  import { page } from '$app/state';
  import { OG_IMAGE, SITE_NAME, jsonLdScript, metaDescription, type JsonLd } from '$lib/seo';

  type Props = {
    title: string;
    description: string;
    /** Canonical path with only the query parameters that change the content. Default: the path without query. */
    path?: string;
    type?: 'website' | 'article';
    /** Absolute https URL. Default: the site's preview image. */
    image?: string | null;
    publishedAt?: Date | string | null;
    updatedAt?: Date | string | null;
    /** For public pages with nothing to find yet (e.g. an empty news section). */
    noindex?: boolean;
    jsonLd?: JsonLd[];
  };

  let {
    title,
    description,
    path,
    type = 'website',
    image = null,
    publishedAt = null,
    updatedAt = null,
    noindex = false,
    jsonLd = [],
  }: Props = $props();

  // On the server this is ORIGIN, whatever host the request came through.
  const origin = $derived(page.url.origin);
  const url = $derived(origin + (path ?? page.url.pathname));
  const summary = $derived(metaDescription(description));
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={summary} />
  {#if noindex}
    <meta name="robots" content="noindex, follow" />
  {:else}
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <link rel="canonical" href={url} />
  {/if}
  <meta property="og:site_name" content={SITE_NAME} />
  <meta property="og:locale" content="es_ES" />
  <meta property="og:type" content={type} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={summary} />
  <meta property="og:url" content={url} />
  {#if image}
    <meta property="og:image" content={image} />
  {:else}
    <meta property="og:image" content="{origin}{OG_IMAGE.path}" />
    <meta property="og:image:width" content={String(OG_IMAGE.width)} />
    <meta property="og:image:height" content={String(OG_IMAGE.height)} />
    <meta property="og:image:alt" content={OG_IMAGE.alt} />
  {/if}
  {#if type === 'article' && publishedAt}
    <meta property="article:published_time" content={new Date(publishedAt).toISOString()} />
    {#if updatedAt}<meta property="article:modified_time" content={new Date(updatedAt).toISOString()} />{/if}
  {/if}
  <meta name="twitter:card" content="summary_large_image" />
  {#if jsonLd.length}
    <!-- Data, not code: browsers never run this type, so the CSP does not apply to it. jsonLdScript escapes it. -->
    {@html jsonLdScript(jsonLd)}
  {/if}
</svelte:head>
