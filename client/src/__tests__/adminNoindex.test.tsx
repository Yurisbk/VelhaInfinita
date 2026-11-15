import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, cleanup } from '@testing-library/react';
import App from '../App';

// index.html ships `index, follow` for every route; the admin (with or without the trailing slash) must not be indexed.
const robots = () => document.querySelector('meta[name="robots"]')!.getAttribute('content');

beforeEach(() => {
  const meta = document.createElement('meta');
  meta.name = 'robots';
  meta.content = 'index, follow';
  document.head.append(meta);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
});

afterEach(() => {
  cleanup();
  document.querySelector('meta[name="robots"]')?.remove();
  vi.unstubAllGlobals();
});

describe('meta robots', () => {
  it.each(['/admin', '/admin/', '/ADMIN', '/Admin/', '/admin//'])('%s fica noindex', async (path) => {
    window.history.pushState({}, '', path);
    render(<App />);
    await waitFor(() => expect(robots()).toBe('noindex, nofollow'));
  });

  it('as outras páginas continuam indexáveis', async () => {
    window.history.pushState({}, '', '/privacidade');
    render(<App />);
    await waitFor(() => expect(robots()).toBe('index, follow'));
  });
});
