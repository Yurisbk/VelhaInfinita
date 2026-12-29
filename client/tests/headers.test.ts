// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { preview, PreviewServer } from 'vite';
import vercel from '../vercel.json';

type Rule = { source: string; headers: { key: string; value: string }[] };
const rules = vercel.headers as Rule[];
const rule = (source: string) => rules.find((r) => r.source === source)!;
// The router opens the admin for any casing and trailing slashes, so the header must cover them all.
const ADMIN = '/([aA][dD][mM][iI][nN]/*)';
const ADMIN_PATHS = ['/admin', '/admin/', '/ADMIN', '/Admin/', '/admin//'];

// Decision 8 of the plan (.claude/plans/2026-10-12-entrega-3-web.md) is the source of truth, plus the hash of the
// inline theme script in index.html (no flash of the wrong theme before the bundle loads).
const THEME_SCRIPT_HASH = "'sha256-Ud5eUpxySiIDYJS3H6+KHYIYVpgVjEg35Ie8H9jwg1g='";
const CSP =
  `default-src 'self'; script-src 'self' ${THEME_SCRIPT_HASH}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; ` +
  "connect-src 'self' https://velhainfinita.onrender.com wss://velhainfinita.onrender.com; frame-ancestors 'none'; " +
  "base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";

describe('index.html', () => {
  it('o único script inline é o do tema, liberado na CSP pelo hash', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(inline).toHaveLength(1);
    const hash = `'sha256-${createHash('sha256').update(inline[0], 'utf8').digest('base64')}'`;
    expect(hash).toBe(THEME_SCRIPT_HASH);
  });
});

describe('vercel.json', () => {
  it('tem os headers de segurança da decisão 8 em todas as rotas', () => {
    expect(Object.fromEntries(rule('/(.*)').headers.map((h) => [h.key, h.value]))).toEqual({
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
      'X-Frame-Options': 'DENY',
    });
    expect(rule(ADMIN).headers).toEqual([{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]);
    expect(rule('/app-ads.txt').headers).toEqual([{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }]);
  });
});

describe('vite preview serve os mesmos headers do vercel.json', () => {
  let server: PreviewServer;
  let base: string;
  const outDir = mkdtempSync(join(tmpdir(), 'velha-preview-'));

  beforeAll(async () => {
    writeFileSync(join(outDir, 'index.html'), '<!doctype html><title>t</title>');
    writeFileSync(join(outDir, 'app-ads.txt'), '# placeholder\n');
    server = await preview({
      configFile: resolve(__dirname, '../vite.config.ts'),
      root: resolve(__dirname, '..'),
      logLevel: 'silent',
      build: { outDir },
      preview: { port: 0, open: false },
    });
    base = server.resolvedUrls!.local[0].replace(/\/$/, '');
  });

  afterAll(async () => {
    await server?.close();
    rmSync(outDir, { recursive: true, force: true });
  });

  async function headersOf(path: string) {
    const res = await fetch(base + path);
    expect(res.status).toBe(200);
    return res.headers;
  }

  it.each(['/', '/cpu', '/privacidade', ...ADMIN_PATHS, '/app-ads.txt'])('%s tem os headers globais', async (path) => {
    const h = await headersOf(path);
    for (const { key, value } of rule('/(.*)').headers) expect(h.get(key), key).toBe(value);
  });

  it.each(ADMIN_PATHS)('%s tem X-Robots-Tag noindex', async (path) => {
    expect((await headersOf(path)).get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it.each(['/', '/administrador', '/privacidade'])('%s não tem X-Robots-Tag', async (path) => {
    expect((await headersOf(path)).get('X-Robots-Tag')).toBeNull();
  });

  it('/app-ads.txt é servido como texto puro', async () => {
    const h = await headersOf('/app-ads.txt');
    expect(h.get('Content-Type')).toBe(rule('/app-ads.txt').headers[0].value);
  });
});
