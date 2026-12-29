import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// Plan 2026-11-15-base-legal, C1–C4: online pages only after the privacy notice is accepted.
type Handler = (...a: unknown[]) => void;
const sock = vi.hoisted(() => ({
  io: (() => {}) as (...a: unknown[]) => unknown,
  emit: (() => {}) as (...a: unknown[]) => void,
  handlers: {} as Record<string, Handler>,
}));
vi.mock('socket.io-client', () => ({ io: (...a: unknown[]) => sock.io(...a) }));

const GATE = 'Aceite o aviso para jogar online';
const fetchMock = vi.fn();

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

function openAt(path: string) {
  window.history.pushState({}, '', path);
  render(<App />);
}

const urls = () => fetchMock.mock.calls.map(([u]) => String(u));
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  clearCookies();
  sock.emit = vi.fn();
  sock.handlers = {};
  sock.io = vi.fn(() => ({
    on: (e: string, h: Handler) => { sock.handlers[e] = h; },
    emit: sock.emit,
    removeAllListeners: vi.fn(),
    disconnect: vi.fn(),
  }));
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(String(url).includes('/leaderboard') ? new Response('[]') : new Response('{}', { status: 404 })),
  );
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
});

describe('partidas online só depois do aceite (web)', () => {
  it.each(['/partida-rapida', '/online', '/ranqueado'])('%s sem aceite mostra o aviso e não abre o socket', async (path) => {
    openAt(path);
    expect(await screen.findByRole('heading', { name: GATE })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/');
    await flush();
    expect(sock.io).not.toHaveBeenCalled();
    expect(sock.emit).not.toHaveBeenCalled();
    expect(urls().filter((u) => u.includes('/player/'))).toEqual([]);
  });

  it.each([
    ['/partida-rapida', /Partida Rápida/],
    ['/online', /Online com Amigo/],
    ['/ranqueado', /Partida Ranqueada/],
  ])('%s com aceite mostra a tela do jogo', async (path, title) => {
    document.cookie = 'ttt_consent=true; path=/';
    document.cookie = 'ttt_player=Ana; path=/';
    openAt(path);
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: GATE })).not.toBeInTheDocument();
    expect(sock.io).toHaveBeenCalled();
  });

  it('aceitar a partir do aviso volta para a tela de origem', async () => {
    const user = userEvent.setup();
    openAt('/ranqueado');
    await user.click(await screen.findByRole('link', { name: 'Ler o aviso e aceitar' }));
    await user.type(await screen.findByLabelText('Seu apelido'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Partida Ranqueada/ })).toBeInTheDocument();
  });

  it.each([
    ['sem origem', undefined],
    ['com origem externa', { from: '//evil.example' }],
    ['com origem externa por barra invertida', { from: '/\\evil.example' }],
  ])('aceitar no Perfil %s volta para o início', async (_label, state) => {
    window.history.pushState({ usr: state, key: 'k', idx: 0 }, '', '/perfil');
    render(<App />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Seu apelido'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Velha Infinita/ })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('quem acabou de aceitar e nunca jogou a ranqueada não busca o perfil (sem 404)', async () => {
    const user = userEvent.setup();
    openAt('/perfil');
    await user.type(await screen.findByLabelText('Seu apelido'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    await screen.findByRole('heading', { level: 1, name: /Velha Infinita/ });
    await user.click(screen.getAllByRole('link', { name: /Ranqueado/ })[0]);
    await screen.findByRole('heading', { level: 1, name: /Partida Ranqueada/ });
    await flush();
    expect(urls().filter((u) => /\/player\/(?!leaderboard)/.test(u))).toEqual([]);
  });


  it('depois de uma ranqueada com ELO aplicado, o início busca o perfil', async () => {
    document.cookie = 'ttt_consent=true; path=/';
    document.cookie = 'ttt_player=Ana; path=/';
    openAt('/ranqueado');
    await screen.findByRole('heading', { level: 1, name: /Partida Ranqueada/ });
    act(() => sock.handlers.elo_update({ newElo: 1016, delta: 16 }));
    await userEvent.setup().click(screen.getAllByRole('link', { name: /Velha Infinita/ })[0]);
    await screen.findByRole('heading', { level: 1, name: /Velha Infinita/ });
    await flush();
    expect(urls().filter((u) => /\/player\/(?!leaderboard)/.test(u)).length).toBeGreaterThan(0);
  });
});
