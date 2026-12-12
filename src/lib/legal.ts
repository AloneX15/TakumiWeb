/** Contact for Takumi Launcher and this website, shown with the Minecraft "not official" notice. */
export const CONTACT_EMAIL = 'marcellcasas150205@hotmail.com';

/** Legal pages, by the path they are served at (the same one under /en). Their texts are in server/legal/. */
export const LEGAL_PAGES = ['condiciones', 'privacidad', 'cookies'] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

export function isLegalPage(value: string): value is LegalPage {
  return (LEGAL_PAGES as readonly string[]).includes(value);
}
