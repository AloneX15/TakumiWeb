/** Launcher screenshots for the home page, one per language. Vite serves them with a hash in the name. */
import type { Locale } from './i18n/core';
import browseEn from './assets/screenshots/browse-en.webp';
import browseEs from './assets/screenshots/browse-es.webp';
import instancesEn from './assets/screenshots/instances-en.webp';
import instancesEs from './assets/screenshots/instances-es.webp';
import skinsEn from './assets/screenshots/skins-en.webp';
import skinsEs from './assets/screenshots/skins-es.webp';

export const SCREENSHOT_SIZE = { width: 1680, height: 1080 };

/** Same order as `home.screenshots` in the messages. */
export const SCREENSHOTS: Record<Locale, readonly string[]> = {
  es: [instancesEs, browseEs, skinsEs],
  en: [instancesEn, browseEn, skinsEn],
};
