// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p));

describe('arquivos públicos (W4, W6)', () => {
  it('app-ads.txt só tem comentários até existir a linha real do AdMob', () => {
    const lines = read('public/app-ads.txt').toString('utf8').split(/\r?\n/).filter((l) => l.trim());
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line, line).toMatch(/^#/);
  });

  it('og-image.png existe e é um PNG 1200×630', () => {
    const png = read('public/og-image.png');
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('index.html não carrega nada de terceiros e usa só %SITE_URL% nas URLs absolutas', () => {
    const html = read('index.html').toString('utf8');
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(html).not.toMatch(/tictactoe-infinite\.app/);
    expect(html).not.toMatch(/<(script|link)[^>]+(src|href)="https?:\/\//);
    expect(html).toContain('<link rel="canonical" href="%SITE_URL%/" />');
  });
});
