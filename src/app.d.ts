import type { Locale } from '$lib/i18n/core';
import type { PublicUser } from '$lib/server/auth';

declare global {
  namespace App {
    interface Locals {
      user: PublicUser | null;
      /** Id of the current web session, to mark it in the session list. */
      sessionId: string | null;
      /** Whether the signed-in user has two-factor authentication on (required for editors and admins). */
      twoFactor: boolean;
      /** Language of the page, from its URL (`/en/…` is English). */
      locale: Locale;
    }
    interface Error {
      message: string;
    }
  }
}

export {};
