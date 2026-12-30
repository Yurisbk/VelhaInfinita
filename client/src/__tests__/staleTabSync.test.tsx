import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// Rodada 3: a aba antiga percebe a exclusão feita em outra aba (cookies relidos antes de cada join e aviso por
// BroadcastChannel/storage), e quem abandona a ranqueada vê o ELO novo sem recarregar.
// Fronteiras simuladas: fetch e socket.io-client, como em qaStaleTabDeletion.test.tsx.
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
let elo = 1000;

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

function consent() {
  document.cookie = `ttt_player_id=${ID}; path=/`;
  document.cookie = 'ttt_consent=true; path=/';
  document.cookie = 'ttt_player=Ana; path=/';
}

const emitted = (event: string) => sock.emit.mock.calls.filter(([e]) => e === event);
const lookups = () => fetchMock.mock.calls.filter(([url]) => String(url).includes(`/api/player/${ID}`)).length;

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  render(<App />);
  return userEvent.setup();
}

beforeEach(() => {
  clearCookies();
  sock.handlers = {};
  sock.emit.mockReset();
  sock.disconnect.mockReset();
  elo = 1000;
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    if (String(url).includes('/leaderboard')) return Promise.resolve(new Response('[]'));
    if (String(url).includes('/api/player/')) {
      return Promise.resolve(new Response(JSON.stringify({ name: 'Ana', elo, rankedWins: 0, rankedLosses: 0, rank: 1 })));
    }
    return Promise.resolve(new Response('{}'));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
  try { localStorage.clear(); } catch { /* jsdom always has it */ }
});

describe('aba aberta antes da exclusão: cookies relidos antes de entrar', () => {
  it('partida rápida: sem o aceite, não entra na fila e mostra a tela de aceite', async () => {
    consent();
    const user = renderAt('/partida-rapida');
    const search = await screen.findByRole('button', { name: 'Procurar oponente' });
    clearCookies();
    await user.click(search);
    expect(emitted('join_queue')).toEqual([]);
    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
    expect(sock.disconnect).toHaveBeenCalled();
  });

  it('sala com amigo: sem o aceite, não cria sala', async () => {
    consent();
    const user = renderAt('/online');
    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    const create = await screen.findByRole('button', { name: 'Criar sala' });
    clearCookies();
    await user.click(create);
    expect(emitted('create_room')).toEqual([]);
    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
  });

  it('ranqueada: com o aceite feito em outra aba com outro id, não entra com o id antigo', async () => {
    consent();
    const user = renderAt('/ranqueado');
    const search = await screen.findByRole('button', { name: 'Procurar partida ranqueada' });
    const otherId = 'ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    document.cookie = `ttt_player_id=${otherId}; path=/`;
    await user.click(search);
    expect(emitted('join_ranked_queue')).toEqual([]);
    // Accepting again in this tab keeps the other tab's id instead of overwriting it.
    await user.click(await screen.findByRole('link', { name: 'Ler o aviso e aceitar' }));
    await user.type(await screen.findByPlaceholderText('Como quer ser chamado?'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    await user.click(await screen.findByRole('button', { name: 'Procurar partida ranqueada' }));
    expect(emitted('join_ranked_queue').map(([, p]) => (p as { playerId: string }).playerId)).toEqual([otherId]);
  });
});

describe('aviso da exclusão para as outras abas', () => {
  it('BroadcastChannel: a mensagem de outra aba volta esta aba à tela de aceite e desconecta o socket', async () => {
    consent();
    renderAt('/ranqueado');
    await screen.findByRole('button', { name: 'Procurar partida ranqueada' });
    clearCookies();
    const otherTab = new BroadcastChannel('ttt_player');
    otherTab.postMessage('deleted');
    otherTab.close();
    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
    expect(sock.disconnect).toHaveBeenCalled();
  });

  it('BroadcastChannel: excluir os dados avisa as outras abas', async () => {
    consent();
    const received = vi.fn();
    const otherTab = new BroadcastChannel('ttt_player');
    otherTab.onmessage = received;
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    const user = renderAt('/perfil');
    await user.click(await screen.findByRole('button', { name: 'Excluir meus dados' }));
    await user.click(screen.getByRole('button', { name: 'Sim, excluir' }));
    await waitFor(() => expect(received).toHaveBeenCalled());
    otherTab.close();
  });

  it('sem BroadcastChannel: o evento storage de outra aba volta esta aba à tela de aceite', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    consent();
    renderAt('/partida-rapida');
    await screen.findByRole('button', { name: 'Procurar oponente' });
    clearCookies();
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'ttt_player_deleted', newValue: '1' })); });
    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
    expect(sock.disconnect).toHaveBeenCalled();
  });

  it('sem BroadcastChannel: excluir os dados grava a chave que dispara o storage nas outras abas', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    consent();
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    const user = renderAt('/perfil');
    await user.click(await screen.findByRole('button', { name: 'Excluir meus dados' }));
    await user.click(screen.getByRole('button', { name: 'Sim, excluir' }));
    await waitFor(() => expect(localStorage.getItem('ttt_player_deleted')).toBeTruthy());
  });
});

describe('abandono da ranqueada', () => {
  async function startRankedGame() {
    consent();
    const user = renderAt('/ranqueado');
    expect(await screen.findByText('1000')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Procurar partida ranqueada' }));
    act(() => { sock.fire('connect'); sock.fire('game_start', { symbol: 'X', opponentName: 'Rival' }); });
    return user;
  }

  it('"Desistir da partida": quando o servidor aplica o ELO, a tela mostra o ELO novo', async () => {
    const user = await startRankedGame();
    await user.click(screen.getByRole('button', { name: 'Desistir da partida' }));
    elo = 984;
    act(() => { sock.fire('elo_update', { newElo: 984, delta: -16 }); });
    expect(await screen.findByText('984')).toBeInTheDocument();
  });

  it('sair da página no meio: fica conectado até o elo_update e o início mostra o ELO novo', async () => {
    const user = await startRankedGame();
    await user.click(screen.getByRole('link', { name: /Velha Infinita/ }));
    expect(emitted('leave_room')).toHaveLength(1);
    expect(sock.disconnect).not.toHaveBeenCalled();
    const before = lookups();
    elo = 984;
    act(() => { sock.fire('elo_update', { newElo: 984, delta: -16 }); });
    expect(sock.disconnect).toHaveBeenCalled();
    await waitFor(() => expect(lookups()).toBeGreaterThan(before));
    expect(await screen.findByText('984')).toBeInTheDocument();
  });
});

describe('contrato novo: GET /api/player/:id → 204 sem perfil', () => {
  it('/ranqueado com 204 mostra ELO padrão e não escreve erro no console', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(String(url).includes('/leaderboard') ? new Response('[]') : new Response(null, { status: 204 })),
    );
    consent();
    renderAt('/ranqueado');
    expect(await screen.findByText('1000')).toBeInTheDocument();
    await waitFor(() => expect(lookups()).toBe(1));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByText('0/5')).toBeInTheDocument(); // no profile yet: placement game 1
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
