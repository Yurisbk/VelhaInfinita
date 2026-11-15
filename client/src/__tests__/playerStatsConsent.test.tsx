import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../App';

vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), emit: vi.fn(), removeAllListeners: vi.fn(), disconnect: vi.fn(), connected: false }),
}));

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

const fetchMock = vi.fn();

function playerLookups() {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => /\/api\/player\/(?!leaderboard)/.test(url));
}

beforeEach(() => {
  clearCookies();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      String(url).includes('/leaderboard')
        ? new Response('[]', { status: 200 })
        : new Response(JSON.stringify({ name: 'Ana', elo: 1032, rankedWins: 2, rankedLosses: 1, rank: 3 }), { status: 200 }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
});

describe('estatísticas do jogador só depois do consentimento', () => {
  for (const path of ['/', '/ranqueado']) {
    it(`${path} na primeira visita não envia o identificador ao servidor`, async () => {
      window.history.pushState({}, '', path);
      render(<App />);
      // /ranqueado shows the consent gate (plan 2026-11-15-base-legal, C1).
      await screen.findByRole('heading', { name: path === '/' ? /Velha Infinita/ : 'Aceite o aviso para jogar online' });
      await new Promise((r) => setTimeout(r, 0));
      expect(playerLookups()).toEqual([]);
    });
  }

  it('/ com consentimento mostra o ELO do jogador', async () => {
    document.cookie = 'ttt_player_id=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee; path=/';
    document.cookie = 'ttt_consent=true; path=/';
    document.cookie = 'ttt_player=Ana; path=/';
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(await screen.findByText('1032')).toBeInTheDocument();
    expect(playerLookups()).toHaveLength(1);
  });

  // Plan for the 404 of task 4: the server answers "no profile yet" with 200 null (or 204) instead of 404.
  it.each([
    ['200 null', () => new Response('null', { status: 200 })],
    ['204', () => new Response(null, { status: 204 })],
  ])('/ com consentimento e servidor sem perfil (%s) não mostra ELO', async (_label, reply) => {
    fetchMock.mockImplementation(() => Promise.resolve(reply()));
    document.cookie = 'ttt_player_id=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee; path=/';
    document.cookie = 'ttt_consent=true; path=/';
    document.cookie = 'ttt_player=Ana; path=/';
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(await screen.findByText(/Bem-vindo, Ana/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(playerLookups()).toHaveLength(1);
    expect(screen.getByText(/ver seu ELO e posição aqui/)).toBeInTheDocument();
  });
});
