/**
 * Contact for Takumi Launcher and this website, shown with the Minecraft "not official" notice and in the legal pages.
 * It is on the site's own domain, which lives only in ORIGIN: the address must exist there (docs/DEPLOY.md).
 */
export const contactEmail = (hostname: string) => `contacto@${hostname}`;

/** Legal pages, by the path they are served at (the same one under /en). Their texts are in server/legal/. */
export const LEGAL_PAGES = ['condiciones', 'privacidad', 'cookies'] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

export function isLegalPage(value: string): value is LegalPage {
  return (LEGAL_PAGES as readonly string[]).includes(value);
}
