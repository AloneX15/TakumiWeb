import { localizePath, type Locale } from '$lib/i18n/core';
import loadersEn from './en/fabric-vs-forge-vs-neoforge-vs-quilt.md?raw';
import performanceEn from './en/improve-minecraft-performance.md?raw';
import modsEn from './en/install-minecraft-mods.md?raw';
import modpacksEn from './en/install-modrinth-modpacks.md?raw';
import loadersEs from './es/fabric-forge-neoforge-quilt.md?raw';
import modpacksEs from './es/instalar-modpack-mrpack.md?raw';
import modsEs from './es/instalar-mods-minecraft.md?raw';
import performanceEs from './es/mejorar-rendimiento-minecraft.md?raw';

// Guides are part of the code, not of the database: they describe the launcher's own screens, so they change with it.
// When editing one, update its `updatedAt` (search engines read it from the sitemap). Slugs are public URLs: keep them.
// Every guide exists in every language, each with its own slug: /guias/<es slug> and /en/guias/<en slug>.

export type GuideText = {
  slug: string;
  title: string;
  /** Meta description and card text: at most 160 characters. */
  description: string;
  body: string;
};

export type Guide = { publishedAt: Date; updatedAt: Date; text: Record<Locale, GuideText> };

const FIRST = new Date('2026-12-11T12:00:00Z');

export const GUIDES: readonly Guide[] = [
  {
    publishedAt: FIRST,
    updatedAt: FIRST,
    text: {
      es: {
        slug: 'instalar-mods-minecraft',
        title: 'Cómo instalar mods en Minecraft Java',
        description:
          'Guía paso a paso para instalar mods en Minecraft Java: elegir versión y cargador, descargarlos de Modrinth con sus dependencias y resolver errores.',
        body: modsEs,
      },
      en: {
        slug: 'install-minecraft-mods',
        title: 'How to install Minecraft Java mods',
        description:
          'Step-by-step guide to install Minecraft Java mods: pick a version and a mod loader, get mods from Modrinth with their dependencies and fix errors.',
        body: modsEn,
      },
    },
  },
  {
    publishedAt: FIRST,
    updatedAt: FIRST,
    text: {
      es: {
        slug: 'instalar-modpack-mrpack',
        title: 'Cómo instalar modpacks de Modrinth (.mrpack)',
        description:
          'Instala un modpack de Modrinth desde el buscador o desde un archivo .mrpack, y aprende cuánta memoria necesita y cómo añadirle mods sin romperlo.',
        body: modpacksEs,
      },
      en: {
        slug: 'install-modrinth-modpacks',
        title: 'How to install Modrinth modpacks (.mrpack)',
        description:
          'Install a Modrinth modpack from the search or from a .mrpack file, and learn how much memory it needs and how to add mods without breaking it.',
        body: modpacksEn,
      },
    },
  },
  {
    publishedAt: FIRST,
    updatedAt: FIRST,
    text: {
      es: {
        slug: 'fabric-forge-neoforge-quilt',
        title: 'Fabric, Forge, NeoForge o Quilt: cuál elegir',
        description:
          'Diferencias entre Fabric, Forge, NeoForge y Quilt, y cómo elegir el cargador de mods de Minecraft según los mods y la versión que quieras jugar.',
        body: loadersEs,
      },
      en: {
        slug: 'fabric-vs-forge-vs-neoforge-vs-quilt',
        title: 'Fabric vs Forge vs NeoForge vs Quilt: which to choose',
        description:
          'The differences between Fabric, Forge, NeoForge and Quilt, and how to choose a Minecraft mod loader for the mods and version you want to play.',
        body: loadersEn,
      },
    },
  },
  {
    publishedAt: FIRST,
    updatedAt: FIRST,
    text: {
      es: {
        slug: 'mejorar-rendimiento-minecraft',
        title: 'Cómo mejorar el rendimiento de Minecraft y ganar FPS',
        description:
          'Sube los FPS en Minecraft Java: ajustes gráficos que más pesan, mods como Sodium y Lithium, memoria RAM recomendada y tarjeta gráfica dedicada.',
        body: performanceEs,
      },
      en: {
        slug: 'improve-minecraft-performance',
        title: 'How to improve Minecraft performance and get more FPS',
        description:
          'Get more FPS in Minecraft Java: the heaviest graphics settings, mods such as Sodium and Lithium, recommended RAM and the dedicated graphics card.',
        body: performanceEn,
      },
    },
  },
];

/** The guide's page in each language. */
export function guidePaths(guide: Guide): Record<Locale, string> {
  return {
    es: localizePath(`/guias/${guide.text.es.slug}`, 'es'),
    en: localizePath(`/guias/${guide.text.en.slug}`, 'en'),
  };
}

/**
 * The guide with this slug in `locale`. A slug of another language (a link shared before switching) gives
 * `redirect`, the path of the same guide in `locale`.
 */
export function findGuide(slug: string, locale: Locale): { guide: Guide } | { redirect: string } | null {
  const own = GUIDES.find((guide) => guide.text[locale].slug === slug);
  if (own) return { guide: own };
  const other = GUIDES.find((guide) => Object.values(guide.text).some((text) => text.slug === slug));
  return other ? { redirect: guidePaths(other)[locale] } : null;
}

export function guideSummary(guide: Guide, locale: Locale) {
  const { slug, title, description } = guide.text[locale];
  return { slug, title, description, href: guidePaths(guide)[locale] };
}
