import loaders from './fabric-forge-neoforge-quilt.md?raw';
import mods from './instalar-mods-minecraft.md?raw';
import modpacks from './instalar-modpack-mrpack.md?raw';
import performance from './mejorar-rendimiento-minecraft.md?raw';

// Guides are part of the code, not of the database: they describe the launcher's own screens, so they change with it.
// When editing one, update its `updatedAt` (search engines read it from the sitemap). Slugs are public URLs: keep them.

export type Guide = {
  slug: string;
  title: string;
  /** Meta description and card text: at most 160 characters. */
  description: string;
  publishedAt: Date;
  updatedAt: Date;
  body: string;
};

const FIRST = new Date('2026-12-11T12:00:00Z');

export const GUIDES: readonly Guide[] = [
  {
    slug: 'instalar-mods-minecraft',
    title: 'Cómo instalar mods en Minecraft Java',
    description:
      'Guía paso a paso para instalar mods en Minecraft Java: elegir versión y cargador, descargarlos de Modrinth con sus dependencias y resolver errores.',
    publishedAt: FIRST,
    updatedAt: FIRST,
    body: mods,
  },
  {
    slug: 'instalar-modpack-mrpack',
    title: 'Cómo instalar modpacks de Modrinth (.mrpack)',
    description:
      'Instala un modpack de Modrinth desde el buscador o desde un archivo .mrpack, y aprende cuánta memoria necesita y cómo añadirle mods sin romperlo.',
    publishedAt: FIRST,
    updatedAt: FIRST,
    body: modpacks,
  },
  {
    slug: 'fabric-forge-neoforge-quilt',
    title: 'Fabric, Forge, NeoForge o Quilt: cuál elegir',
    description:
      'Diferencias entre Fabric, Forge, NeoForge y Quilt, y cómo elegir el cargador de mods de Minecraft según los mods y la versión que quieras jugar.',
    publishedAt: FIRST,
    updatedAt: FIRST,
    body: loaders,
  },
  {
    slug: 'mejorar-rendimiento-minecraft',
    title: 'Cómo mejorar el rendimiento de Minecraft y ganar FPS',
    description:
      'Sube los FPS en Minecraft Java: ajustes gráficos que más pesan, mods como Sodium y Lithium, memoria RAM recomendada y tarjeta gráfica dedicada.',
    publishedAt: FIRST,
    updatedAt: FIRST,
    body: performance,
  },
];

export function findGuide(slug: string): Guide | null {
  return GUIDES.find((guide) => guide.slug === slug) ?? null;
}

export const guideSummary = ({ slug, title, description }: Guide) => ({ slug, title, description });
