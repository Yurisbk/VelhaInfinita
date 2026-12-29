// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { en } from '../src/i18n/en';

// The server sends socket errors as Portuguese text; the site translates them by that exact text.
describe('erros do socket do servidor', () => {
  it('toda mensagem emitida em server/src/sockets/gameSocket.ts tem tradução em inglês', () => {
    const source = readFileSync(resolve(__dirname, '../../server/src/sockets/gameSocket.ts'), 'utf8');
    const messages = new Set([...source.matchAll(/emit\('error', '([^']+)'\)/g)].map((m) => m[1]));
    expect(messages.size).toBeGreaterThan(5);
    for (const msg of messages) expect(Object.keys(en.match.serverErrors), msg).toContain(msg);
  });
});
