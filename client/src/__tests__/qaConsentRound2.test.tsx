import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// QA, rodada 2 (plano .claude/plans/2026-11-15-base-legal.md): C2, C3 e C4 vistos de fora,
// pela App inteira, com o fetch e o socket.io-client como únicas fronteiras simuladas.
const sock = vi.hoisted(() => ({ io: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: (...a: unknown[]) => sock.io(...a) }));

const GATE = 'Aceite o aviso para jogar online';
const NICK = 'Zezinho';
const fetchMock = vi.fn();

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

const calls = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    method: (init as RequestInit | undefined)?.method ?? 'GET',
    body: String((init as RequestInit | undefined)?.body ?? ''),
  }));

beforeEach(() => {
  clearCookies();
  sock.io.mockReset();
  sock.io.mockImplementation(() => ({ on: vi.fn(), emit: vi.fn(), removeAllListeners: vi.fn(), disconnect: vi.fn() }));
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }));
    if (String(url).includes('/leaderboard')) return Promise.resolve(new Response('[]'));
    return Promise.resolve(new Response('{}', { status: 201 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
});

describe('C4: antes do aceite só saem o warm-up e o resultado sem nome', () => {
  it('uma partida contra a CPU com apelido digitado não envia apelido, id nem cookie', async () => {
    window.history.pushState({}, '', '/cpu');
    render(<App />);
    const user = userEvent.setup();
    // The CPU setup labels its input only by placeholder.
    const name = await screen.findByPlaceholderText('Seu nome');
    await user.clear(name);
    await user.type(name, NICK);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('button', { name: /Fácil/ }));

    // Plays the first empty cell until the game ends (the easy CPU answers after a short delay).
    await waitFor(
      async () => {
        if (screen.queryByRole('button', { name: 'Jogar novamente' })) return;
        const empty = screen.queryAllByRole('button', { name: /^Célula \d: vazia$/ }).filter((b) => !b.hasAttribute('disabled'));
        if (empty.length) await user.click(empty[0]);
        throw new Error('partida em andamento');
      },
      { timeout: 15000, interval: 50 },
    );
    await waitFor(() => expect(calls().some((c) => c.url.endsWith('/api/stats/game'))).toBe(true));

    const all = calls();
    // Only the two calls allowed by C4.
    expect(all.filter((c) => !(c.url.endsWith('/api/health') || (c.url.endsWith('/api/stats/game') && c.method === 'POST')))).toEqual([]);
    const report = JSON.parse(all.find((c) => c.url.endsWith('/api/stats/game'))!.body);
    // Fields from the plan text ("modo, vencedor, jogadas, duração e dificuldade") plus the human symbol.
    expect(Object.keys(report).sort()).toEqual(['difficulty', 'durationSeconds', 'humanSymbol', 'mode', 'moves', 'winner']);
    for (const c of all) {
      expect(c.url + c.body).not.toContain(NICK);
      expect(c.url + c.body).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-/);
    }
    expect(document.cookie.split('; ').filter((c) => c.startsWith('ttt_'))).toEqual([]);
    expect(sock.io).not.toHaveBeenCalled();
  }, 20000);
});

describe('C2: só volta para origem interna depois do aceite', () => {
  it.each([
    ['URL absoluta', 'https://evil.example/ranqueado'],
    ['esquema javascript', 'javascript:alert(1)'],
    ['valor que não é texto', 42],
  ])('origem %s vai para o início', async (_label, from) => {
    window.history.pushState({ usr: { from }, key: 'k', idx: 0 }, '', '/perfil');
    render(<App />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Seu apelido'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Velha Infinita/ })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });
});

describe('C1 + C3: depois de excluir os dados, o online volta a pedir o aceite', () => {
  it('excluir no Perfil apaga os 3 cookies, e /ranqueado mostra o aviso sem abrir socket', async () => {
    document.cookie = 'ttt_player_id=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee; path=/';
    document.cookie = 'ttt_player=Ana; path=/';
    document.cookie = 'ttt_consent=true; path=/';
    window.history.pushState({}, '', '/perfil');
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Excluir meus dados' }));
    await user.click(screen.getByRole('button', { name: 'Sim, excluir' }));
    await screen.findByRole('heading', { level: 1, name: /Velha Infinita/ });

    expect(calls().filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual([
      '/api/player/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    ]);
    expect(document.cookie.split('; ').filter((c) => c.startsWith('ttt_'))).toEqual([]);

    await user.click(screen.getAllByRole('link', { name: /Ranqueado/ })[0]);
    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
    expect(sock.io).not.toHaveBeenCalled();
    expect(document.cookie.split('; ').filter((c) => c.startsWith('ttt_'))).toEqual([]);
  });
});
