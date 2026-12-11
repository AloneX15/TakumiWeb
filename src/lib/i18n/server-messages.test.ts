import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { USERNAME_RULE } from '$lib/validation';
import { TRANSLATED_MESSAGES, translateServerMessage } from './server-messages';

/** The source code outside the catalogs, with the values of the constants that messages are built from. */
function sourceText(dir = 'src'): string {
  return readdirSync(dir, { withFileTypes: true })
    .map((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return path.endsWith(join('lib', 'i18n')) ? '' : sourceText(path);
      return /\.(ts|svelte)$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? readFileSync(path, 'utf8') : '';
    })
    .join('\n')
    .replaceAll('${USERNAME_RULE}', USERNAME_RULE);
}

describe('server messages', () => {
  it('translate only texts the server really writes', () => {
    const source = sourceText();
    expect(TRANSLATED_MESSAGES.filter((message) => !source.includes(message))).toEqual([]);
  });

  it('stay in Spanish on Spanish pages and when unknown', () => {
    expect(translateServerMessage('Usuario o contraseña incorrectos.', 'es')).toBe('Usuario o contraseña incorrectos.');
    expect(translateServerMessage('Usuario o contraseña incorrectos.', 'en')).toBe('Wrong username or password.');
    expect(translateServerMessage('Algo nuevo.', 'en')).toBe('Algo nuevo.');
  });

  it('keep the values of messages with parts', () => {
    expect(translateServerMessage('Esta cuenta está suspendida. Motivo: spam', 'en')).toContain('spam');
  });
});
