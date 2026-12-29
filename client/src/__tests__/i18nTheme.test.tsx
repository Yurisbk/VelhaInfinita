import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import QuickMatch from '../pages/QuickMatch';
import { PlayerProvider } from '../context/PlayerContext';
import { I18nProvider } from '../i18n/I18nContext';
import { pt } from '../i18n/pt';
import { en } from '../i18n/en';

type Handler = (...args: unknown[]) => void;
const socket = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  fire(event: string, ...args: unknown[]) { this.handlers[event]?.(...args); },
}));

vi.mock('socket.io-client', () => ({
  io: () => ({
    on: (event: string, h: Handler) => { socket.handlers[event] = h; },
    emit: vi.fn(),
    removeAllListeners: vi.fn(),
    disconnect: vi.fn(),
  }),
}));

function renderApp(path = '/') {
  window.history.pushState({}, '', path);
  const user = userEvent.setup();
  render(<App />);
  return user;
}

/** Keys and value kinds of a dictionary, so pt and en can be compared structurally. */
function shape(value: unknown): unknown {
  if (typeof value === 'function') return 'fn';
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
  }
  return typeof value;
}

beforeEach(() => {
  socket.handlers = {};
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
});

const picker = () => within(screen.getByRole('dialog'));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('dicionários', () => {
  it('inglês tem as mesmas chaves e tipos do português', () => {
    // serverErrors is a lookup table (empty in Portuguese, the server's own language).
    const strip = ({ match: { serverErrors: _, ...match }, ...rest }: typeof pt) => ({ ...rest, match });
    expect(shape(strip(en))).toEqual(shape(strip(pt)));
  });
});

describe('escolha do idioma no primeiro acesso', () => {
  it('sem idioma salvo, pede a escolha e deixa a página em português por trás', () => {
    localStorage.clear();
    renderApp();
    expect(screen.getByRole('dialog', { name: /Escolha o idioma/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Partida Rápida' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('escolher inglês traduz o site, salva a escolha e não pergunta de novo', async () => {
    localStorage.clear();
    const user = renderApp();
    await user.click(picker().getByRole('button', { name: 'English' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Quick Match' })).toBeInTheDocument();
    expect(localStorage.getItem('ttt_lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('Infinite Tic-Tac-Toe | Never a Draw!');
  });

  it('escolher português também fecha o seletor e fica salvo', async () => {
    localStorage.clear();
    const user = renderApp();
    await user.click(picker().getByRole('button', { name: 'Português' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem('ttt_lang')).toBe('pt');
  });

  it.each([
    ['pt-BR', 'Português'],
    ['en-US', 'English'],
    ['es-ES', 'English'],
  ])('navegador em %s sugere %s primeiro', (browserLang, first) => {
    localStorage.clear();
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(browserLang);
    renderApp();
    const buttons = picker().getAllByRole('button');
    expect(buttons[0]).toHaveTextContent(first);
    expect(buttons[0]).toHaveFocus();
  });

  it('volta salva em inglês: sem seletor e direto em inglês', () => {
    localStorage.setItem('ttt_lang', 'en');
    renderApp();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Online with a Friend' })).toBeInTheDocument();
  });

  it('o rodapé troca o idioma depois', async () => {
    localStorage.setItem('ttt_lang', 'en');
    const user = renderApp();
    await user.click(screen.getByRole('button', { name: /Português/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Online com Amigo' })).toBeInTheDocument();
    expect(localStorage.getItem('ttt_lang')).toBe('pt');
    expect(screen.getByRole('button', { name: /English/ })).toHaveAttribute('lang', 'en');
  });

  it('localStorage bloqueado: escolhe mesmo assim e o site funciona nesta visita', async () => {
    localStorage.clear();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const user = renderApp();
    await user.click(picker().getByRole('button', { name: 'English' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Quick Match' })).toBeInTheDocument();
  });
});

describe('páginas em inglês', () => {
  beforeEach(() => localStorage.setItem('ttt_lang', 'en'));

  it('/privacidade mostra a política traduzida, com o aviso de que vale a versão em português', async () => {
    renderApp('/privacidade');
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument();
    expect(document.body).toHaveTextContent('If the two differ, the Portuguese version prevails.');
    expect(document.body).toHaveTextContent('[to be defined before publishing]');
    expect(document.title).toBe('Privacy policy | Velha Infinita');
  });

  it('/excluir-dados mostra a página traduzida com o botão de exclusão', async () => {
    renderApp('/excluir-dados');
    expect(await screen.findByRole('heading', { level: 1, name: 'Delete my data' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Delete my data' }).length).toBeGreaterThan(0);
  });

  it('erro do servidor (em português) aparece traduzido', () => {
    render(
      <MemoryRouter>
        <I18nProvider>
          <PlayerProvider><QuickMatch /></PlayerProvider>
        </I18nProvider>
      </MemoryRouter>,
    );
    act(() => {
      socket.fire('connect');
      socket.fire('error', 'Sala cheia.');
    });
    expect(screen.getByRole('alert')).toHaveTextContent('The room is full.');
  });

  it('erro desconhecido do servidor aparece como veio', () => {
    render(
      <MemoryRouter>
        <I18nProvider>
          <PlayerProvider><QuickMatch /></PlayerProvider>
        </I18nProvider>
      </MemoryRouter>,
    );
    act(() => { socket.fire('error', 'Mensagem nova do servidor.'); });
    expect(screen.getByRole('alert')).toHaveTextContent('Mensagem nova do servidor.');
  });
});

describe('tema claro e escuro', () => {
  it('sem escolha e sem preferência do sistema, começa escuro', () => {
    renderApp();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Usar tema claro' })).toBeInTheDocument();
  });

  it('o botão alterna o tema, salva a escolha e atualiza o rótulo', async () => {
    const user = renderApp();
    await user.click(screen.getByRole('button', { name: 'Usar tema claro' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('ttt_theme')).toBe('light');
    expect(screen.getByRole('button', { name: 'Usar tema escuro' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Usar tema escuro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('ttt_theme')).toBe('dark');
  });

  it('volta com o tema salvo', () => {
    localStorage.setItem('ttt_theme', 'light');
    renderApp();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('sem escolha, segue o sistema em modo claro', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q === '(prefers-color-scheme: light)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    renderApp();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('rótulo do botão em inglês', () => {
    localStorage.setItem('ttt_lang', 'en');
    renderApp();
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();
  });
});
