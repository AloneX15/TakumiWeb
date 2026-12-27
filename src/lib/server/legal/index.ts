import { DELETION_GRACE_DAYS } from '$lib/account-deletion';
import type { Locale } from '$lib/i18n/core';
import { contactEmail, type LegalPage } from '$lib/legal';
import { NOTICE_COOKIE } from '../notice-cookie';
import { SECURE_SESSION_COOKIE } from '../session-cookie';
import { CHALLENGE_COOKIE } from '../two-factor/cookie';
import termsEn from './en/condiciones.md?raw';
import cookiesEn from './en/cookies.md?raw';
import privacyEn from './en/privacidad.md?raw';
import termsEs from './es/condiciones.md?raw';
import cookiesEs from './es/cookies.md?raw';
import privacyEs from './es/privacidad.md?raw';

// These texts describe what the code does (data kept, cookies, deadlines): when that changes, change them in both
// languages and update the page's `updatedAt`, which visitors and the sitemap show.

export type LegalText = {
  title: string;
  /** Meta description: at most 160 characters. */
  description: string;
  /** Markdown, with the values the code owns already filled in, except the contact address: see `withContact`. */
  body: string;
};

const VALUES: Record<string, string> = {
  days: String(DELETION_GRACE_DAYS),
  session: SECURE_SESSION_COOKIE,
  challenge: CHALLENGE_COOKIE,
  notice: NOTICE_COOKIE,
};

/** Replaces `{{name}}`. An unknown name is left as it is; a test looks for them. */
const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (match, name: string) => VALUES[name] ?? match);

/** Fills in `{{email}}`, which depends on the domain the site is served from. */
export const withContact = (body: string, hostname: string) => body.replaceAll('{{email}}', contactEmail(hostname));

/** Contact address on the site's domain. */
const CONTACT = new Date('2026-12-27T12:00:00Z');

export const LEGAL_TEXTS: Record<LegalPage, { updatedAt: Date; text: Record<Locale, LegalText> }> = {
  condiciones: {
    updatedAt: CONTACT,
    text: {
      es: {
        title: 'Condiciones de uso',
        description:
          'Condiciones de uso de Takumi Launcher y de la cuenta de Takumi: qué ofrecemos, qué no está permitido, el contenido que subes y cómo darte de baja.',
        body: fill(termsEs),
      },
      en: {
        title: 'Terms of use',
        description:
          'Terms of use of Takumi Launcher and the Takumi account: what we offer, what is not allowed, the content you upload and how to leave.',
        body: fill(termsEn),
      },
    },
  },
  privacidad: {
    updatedAt: CONTACT,
    text: {
      es: {
        title: 'Política de privacidad',
        description:
          'Qué datos guardan Takumi Launcher y su web, para qué se usan, quién puede verlos, cuánto tiempo se conservan y cómo ejercer tus derechos.',
        body: fill(privacyEs),
      },
      en: {
        title: 'Privacy policy',
        description:
          'What data Takumi Launcher and its website keep, what it is used for, who can see it, how long it is kept and how to use your rights.',
        body: fill(privacyEn),
      },
    },
  },
  cookies: {
    updatedAt: CONTACT,
    text: {
      es: {
        title: 'Política de cookies',
        description:
          'La web de Takumi Launcher solo usa cookies propias y necesarias. Cuáles son, para qué sirven, cuánto duran y cómo borrarlas.',
        body: fill(cookiesEs),
      },
      en: {
        title: 'Cookie policy',
        description:
          'The Takumi Launcher website only uses its own, necessary cookies. What they are for, how long they last and how to delete them.',
        body: fill(cookiesEn),
      },
    },
  },
};
