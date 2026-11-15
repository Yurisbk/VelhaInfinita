import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// Rodada 3: "Desistir" seguido de sair da pÃ¡gina nÃ£o pode perder o elo_update.
// Fronteiras simuladas: fetch e socket.io-client. BroadcastChannel e document.cookie sÃ£o os reais do jsdom,
// entÃ£o duas <App /> no mesmo documento se comportam como duas abas do mesmo navegador.
type Handler = (...args: unknown[]) => void;
const sock = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  emit: vi.fn(),
  disconnect: vi.fn(),
  fire(event: string, ...args: unknown[]) { this.handlers[event]?.(...args); },
}));
vi.mock('socket.io-client', () => ({
  io: () => ({
    on: (event: string, h: Handler) => { sock.handlers[event] = h; },
    emit: sock.emit,
    removeAllListeners: () => { sock.handlers = {}; },
    disconnect: sock.disconnect,
  }),
}));

const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const GATE = 'Aceite o aviso para jogar online';
const fetchMock = vi.fn();
let profile: Response | (() => Response);

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

const cookie = (name: string) =>
  document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1];

function consent() {
  document.cookie = `ttt_player_id=${ID}; path=/`;
  document.cookie = 'ttt_consent=true; path=/';
  document.cookie = 'ttt_player=Ana; path=/';
}

const emitted = (event: string) => sock.emit.mock.calls.filter(([e]) => e === event);
const reply = () => (typeof profile === 'function' ? profile() : profile.clone());

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

beforeEach(() => {
  clearCookies();
  sock.handlers = {};
  sock.emit.mockReset();
  sock.disconnect.mockReset();
  profile = () => new Response(null, { status: 204 });
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/leaderboard')) return Promise.resolve(new Response('[]'));
    if (u.includes('/api/player/') && init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }));
    if (u.includes('/api/player/')) return Promise.resolve(reply());
    return Promise.resolve(new Response('{}'));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  clearCookies();
});

describe('ranqueada: desistir e sair da pÃ¡gina', () => {
  it('Desistir e sair da pÃ¡gina antes do elo_update: o inÃ­cio mostra o ELO novo', async () => {
    consent();
    profile = () => new Response(JSON.stringify({ name: 'Ana', elo: 1000, rankedWins: 0, rankedLosses: 0, rank: 1 }));
    renderAt('/ranqueado');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Procurar partida ranqueada' }));
    act(() => { sock.fire('connect'); sock.fire('game_start', { symbol: 'X', opponentName: 'Rival' }); });
    await user.click(screen.getByRole('button', { name: 'Desistir da partida' }));
    await user.click(screen.getByRole('link', { name: /Velha Infinita/ }));
    expect(await screen.findByText('1000')).toBeInTheDocument();
    expect(sock.disconnect).not.toHaveBeenCalled();
    profile = () => new Response(JSON.stringify({ name: 'Ana', elo: 984, rankedWins: 0, rankedLosses: 1, rank: 1 }));
    act(() => { sock.fire('elo_update', { newElo: 984, delta: -16 }); });
    expect(await screen.findByText('984', {}, { timeout: 1500 })).toBeInTheDocument();
  });
});
