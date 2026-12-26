import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '$lib/i18n/core';
import { accountEmail } from './messages';

const LINK = 'https://takumi.example/x/token-123';

describe.each(LOCALES)('account e-mails (%s)', (locale) => {
  it.each(['verify_email', 'reset_password'] as const)('%s is complete in both versions', (purpose) => {
    const email = accountEmail(purpose, locale, 'steve@example.com', 'steve', LINK);
    // The button and the link to copy.
    expect(email.html.split(`href="${LINK}"`)).toHaveLength(3);
    expect(email.html).toContain('src="https://takumi.example/icon-192.png"');
    expect(email.html).not.toContain('undefined');
    expect(email.text).toContain(LINK);
    expect(email.text).toContain('steve');
    if (process.env.EMAIL_PREVIEW_DIR) writeFileSync(`${process.env.EMAIL_PREVIEW_DIR}/${purpose}-${locale}.html`, email.html);
  });
});

it('escapes what it puts in the HTML', () => {
  const { html } = accountEmail('verify_email', 'es', 'a@example.com', '<b>"x"', LINK);
  expect(html).not.toContain('<b>');
});
