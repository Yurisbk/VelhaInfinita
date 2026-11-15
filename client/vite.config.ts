import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import vercel from './vercel.json';

// Production URL used by canonical, Open Graph, robots.txt and sitemap.xml. Change it here for a custom domain.
const SITE_URL = 'https://velha-infinita.vercel.app';
const SITEMAP_PATHS = ['/', '/local', '/online', '/cpu', '/privacidade', '/excluir-dados'];

/** %SITE_URL% in index.html, robots.txt and sitemap.xml generated from SITE_URL, and a build warning for the legal env. */
function site(): Plugin {
  return {
    name: 'velha-site',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', SITE_URL) },
    configResolved(config) {
      if (config.command !== 'build') return;
      const missing = ['VITE_CONTROLLER_NAME', 'VITE_CONTACT_EMAIL'].filter((k) => !config.env[k]);
      if (missing.length) {
        config.logger.warn(
          `\n[aviso] ${missing.join(' e ')} sem valor: /privacidade e /excluir-dados vão mostrar "[definir antes de publicar]".\n`,
        );
      }
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n` });
      const urls = SITEMAP_PATHS.map((p) => `  <url><loc>${SITE_URL}${p}</loc></url>`).join('\n');
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
    },
  };
}

/** `vite preview` sends the same headers as vercel.json (parity covered by tests/headers.test.ts). */
function vercelHeaders(): Plugin {
  // shortcut: Vercel `source` patterns are read as plain regexes; enough for "/(.*)" and literal paths, revisit for :params.
  const rules = vercel.headers.map((r) => ({ re: new RegExp(`^${r.source}$`), headers: r.headers }));
  return {
    name: 'vercel-headers',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0];
        const headers = rules.filter((r) => r.re.test(path)).flatMap((r) => r.headers);
        const writeHead = res.writeHead.bind(res) as (...a: unknown[]) => typeof res;
        // The static server writes its own Content-Type in writeHead, so apply ours last.
        res.writeHead = ((...args: unknown[]) => {
          for (const { key, value } of headers) {
            res.setHeader(key, value);
            for (const a of args) {
              if (a && typeof a === 'object' && !Array.isArray(a)) {
                for (const k of Object.keys(a)) if (k.toLowerCase() === key.toLowerCase()) delete (a as Record<string, unknown>)[k];
              }
            }
          }
          return writeHead(...args);
        }) as typeof res.writeHead;
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), site(), vercelHeaders()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
