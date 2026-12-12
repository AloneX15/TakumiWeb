<script lang="ts">
  import { page } from '$app/state';
  import { LOCALES, OG_LOCALES, i18n, localizePath, stripLocale, type Locale } from '$lib/i18n';
  import { OG_IMAGE, SITE_NAME, jsonLdScript, metaDescription, type JsonLd } from '$lib/seo';

  type Props = {
    title: string;
    description: string;
    /**
     * The page's path without language prefix, with only the query parameters that change the content. Default: the
     * current path without query. Its version in each language is `localizePath(path, locale)`.
     */
    path?: string;
    /** For pages whose path differs between languages (guides): the full path in each language. */
    paths?: Record<Locale, string>;
    /**
     * For a page whose content exists in one language only (news posts are in Spanish): the canonical URL is that
     * language's page and no alternates are announced.
     */
    contentLocale?: Locale;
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
    paths,
    contentLocale,
    type = 'website',
    image = null,
    publishedAt = null,
    updatedAt = null,
    noindex = false,
    jsonLd = [],
  }: Props = $props();

  // On the server this is ORIGIN, whatever host the request came through.
  const origin = $derived(page.url.origin);
  const locale = $derived(i18n.locale);
  const pathIn = (target: Locale) => paths?.[target] ?? localizePath(path ?? stripLocale(page.url.pathname), target);
  const url = $derived(origin + pathIn(locale));
  const canonical = $derived(origin + pathIn(contentLocale ?? locale));
  const alternates = $derived(contentLocale ? [] : LOCALES.map((target) => ({ target, href: origin + pathIn(target) })));
  const summary = $derived(metaDescription(description));
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={summary} />
  {#if noindex}
    <meta name="robots" content="noindex, follow" />
  {:else}
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <link rel="canonical" href={canonical} />
    {#each alternates as alternate (alternate.target)}
      <link rel="alternate" hreflang={alternate.target} href={alternate.href} />
    {/each}
    {#if alternates.length}<link rel="alternate" hreflang="x-default" href={alternates[0].href} />{/if}
  {/if}
  <meta property="og:site_name" content={SITE_NAME} />
  <meta property="og:locale" content={OG_LOCALES[locale]} />
  {#each LOCALES.filter((other) => other !== locale) as other (other)}
    <meta property="og:locale:alternate" content={OG_LOCALES[other]} />
  {/each}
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
    <meta property="og:image:alt" content={i18n.m.meta.ogImageAlt} />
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
