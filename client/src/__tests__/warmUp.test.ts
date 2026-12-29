import { describe, it, expect, vi } from 'vitest';

describe('warm-up do servidor', () => {
  it('chama GET /api/health uma vez ao carregar o site, sem esperar a resposta', async () => {
    const fetchMock = vi.fn((_url: string) => new Promise<Response>(() => {})); // never answers: loading must not wait
    vi.stubGlobal('fetch', fetchMock);
    document.body.innerHTML = '<div id="root"></div>';

    await import('../main');

    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/api/health'))).toHaveLength(1);
    vi.unstubAllGlobals();
  }, 20_000); // the cold import of the whole app can pass 5 s on a busy machine
});
