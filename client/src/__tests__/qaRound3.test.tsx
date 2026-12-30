import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// QA, rodada 3: casos que staleTabSync.test.tsx não cobre.
// Fronteiras simuladas: fetch e socket.io-client. BroadcastChannel e document.cookie são os reais do jsdom,
// então duas <App /> no mesmo documento se comportam como duas abas do mesmo navegador.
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

describe('aba antiga: cookies relidos antes de cada entrada', () => {
  it('entrar em sala por código: sem o aceite, não envia join_room e mostra a tela de aceite', async () => {
    consent();
    renderAt('/online');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    await user.type(await screen.findByLabelText('Código da sala'), 'ABCD');
    clearCookies();
    await user.click(screen.getByRole('button', { name: 'Entrar na sala' }));
    expect(emitted('join_room')).toEqual([]);
    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
  });

  it('duas abas: a exclusão na aba B tira a aba A da ranqueada, e a aba A nunca entra na fila com o id excluído', async () => {
    consent();
    window.history.pushState({}, '', '/ranqueado');
    const tabA = render(<App />);
    const a = within(tabA.container);
    const searchA = await a.findByRole('button', { name: 'Procurar partida ranqueada' });

    window.history.pushState({}, '', '/perfil');
    const tabB = render(<App />);
    const b = within(tabB.container);
    const user = userEvent.setup();
    await user.click(await b.findByRole('button', { name: 'Excluir meus dados' }));
    await user.click(b.getByRole('button', { name: 'Sim, excluir' }));

    // A aba A recebe o aviso sem recarregar: tela de aceite, botão de busca some, socket desconectado.
    expect(await a.findByRole('heading', { name: GATE })).toBeInTheDocument();
    expect(searchA).not.toBeInTheDocument();
    expect(sock.disconnect).toHaveBeenCalled();
    expect(cookie('ttt_player_id')).toBeUndefined();
    expect(cookie('ttt_consent')).toBeUndefined();
    expect(emitted('join_ranked_queue')).toEqual([]);

    // Aceitar de novo na aba A gera um id novo, nunca o excluído.
    await user.click(a.getByRole('link', { name: 'Ler o aviso e aceitar' }));
    await user.type(await a.findByPlaceholderText('Como quer ser chamado?'), 'Ana');
    await user.click(a.getByRole('button', { name: 'Aceitar e Jogar' }));
    await user.click(await a.findByRole('button', { name: 'Procurar partida ranqueada' }));
    const ids = emitted('join_ranked_queue').map(([, p]) => (p as { playerId: string }).playerId);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe(ID);
    expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('aceite em duas abas', () => {
  it('a aba que aceita depois mantém o id que a outra aba acabou de gravar', async () => {
    renderAt('/perfil');
    const user = userEvent.setup();
    const name = await screen.findByPlaceholderText('Como quer ser chamado?');
    // Outra aba (aberta antes, com outro id só na memória) aceita agora.
    const otherId = 'ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    document.cookie = `ttt_player_id=${otherId}; path=/`;
    document.cookie = 'ttt_consent=true; path=/';
    await user.type(name, 'Ana');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    expect(cookie('ttt_player_id')).toBe(otherId);
  });
});

describe('aviso da exclusão no meio de uma ranqueada', () => {
  it('a aba que está jogando sai da partida na hora, sem esperar o elo_update', async () => {
    consent();
    renderAt('/ranqueado');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Procurar partida ranqueada' }));
    act(() => { sock.fire('connect'); sock.fire('game_start', { symbol: 'X', opponentName: 'Rival' }); });
    expect(await screen.findByRole('button', { name: 'Desistir da partida' })).toBeInTheDocument();

    clearCookies();
    const otherTab = new BroadcastChannel('ttt_player');
    otherTab.postMessage('deleted');
    otherTab.close();

    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
    expect(sock.disconnect).toHaveBeenCalledTimes(1);
    expect(emitted('leave_room')).toEqual([]);
  });
});

describe('abandono da ranqueada: ELO no início sem recarregar', () => {
  it('primeira ranqueada (id ainda sem perfil): sair no meio e o início mostra o ELO quando o servidor aplica', async () => {
    // Aceite feito agora, sem cookie de id anterior: mayHaveProfile começa false e o início não buscava o perfil.
    renderAt('/ranqueado');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'Ler o aviso e aceitar' }));
    await user.type(await screen.findByPlaceholderText('Como quer ser chamado?'), 'Nova');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    await user.click(await screen.findByRole('button', { name: 'Procurar partida ranqueada' }));
    const id = cookie('ttt_player_id')!;
    act(() => { sock.fire('connect'); sock.fire('game_start', { symbol: 'O', opponentName: 'Rival' }); });

    await user.click(screen.getByRole('link', { name: /Velha Infinita/ }));
    expect(await screen.findByText(/ver seu ELO e posição aqui/)).toBeInTheDocument();
    expect(emitted('leave_room')).toHaveLength(1);

    profile = () => new Response(JSON.stringify({ name: 'Nova', elo: 984, rankedWins: 0, rankedLosses: 1, rank: 7 }));
    act(() => { sock.fire('elo_update', { newElo: 984, delta: -16 }); });

    expect(await screen.findByText('984')).toBeInTheDocument();
    expect(screen.getByText('#7')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes(`/api/player/${id}`))).toBe(true);
    expect(sock.disconnect).toHaveBeenCalledTimes(1);
  });

  it('sair no meio sem elo_update do servidor: o socket desconecta depois de 5 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    consent();
    profile = () => new Response(JSON.stringify({ name: 'Ana', elo: 1000, rankedWins: 0, rankedLosses: 0, rank: 1 }));
    renderAt('/ranqueado');
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(await screen.findByRole('button', { name: 'Procurar partida ranqueada' }));
    act(() => { sock.fire('connect'); sock.fire('game_start', { symbol: 'X', opponentName: 'Rival' }); });
    await user.click(screen.getByRole('link', { name: /Velha Infinita/ }));
    expect(emitted('leave_room')).toHaveLength(1);
    expect(sock.disconnect).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(4900); });
    expect(sock.disconnect).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); });
    expect(sock.disconnect).toHaveBeenCalledTimes(1);
  });

  it('partida rápida no meio: sair desconecta na hora (só a ranqueada espera)', async () => {
    consent();
    renderAt('/partida-rapida');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Procurar oponente' }));
    act(() => { sock.fire('connect'); sock.fire('game_start', { symbol: 'X', opponentName: 'Rival' }); });
    await user.click(await screen.findByRole('link', { name: /Velha Infinita/ }));
    await waitFor(() => expect(sock.disconnect).toHaveBeenCalledTimes(1));
    expect(emitted('leave_room')).toEqual([]);
  });
});

describe('GET /api/player/:id sem perfil: 204, e 404 e 400 por robustez', () => {
  it.each([
    ['204', () => new Response(null, { status: 204 })],
    ['404 (servidor antigo)', () => new Response(JSON.stringify({ message: 'Jogador não encontrado.' }), { status: 404 })],
    ['400', () => new Response(JSON.stringify({ message: 'ID inválido.' }), { status: 400 })],
  ])('/ranqueado e / com %s: sem perfil, ELO padrão, sem console.error', async (_label, r) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    profile = r;
    consent();
    const view = renderAt('/ranqueado');
    expect(await screen.findByText('1000')).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).includes(`/api/player/${ID}`))).toBe(true));
    await new Promise((res) => setTimeout(res, 0));
    expect(screen.getByText('0/5')).toBeInTheDocument(); // no profile yet: placement game 1
    view.unmount();

    renderAt('/');
    expect(await screen.findByText(/Bem-vindo, Ana/)).toBeInTheDocument();
    await new Promise((res) => setTimeout(res, 0));
    expect(screen.getByText(/ver seu ELO e posição aqui/)).toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
