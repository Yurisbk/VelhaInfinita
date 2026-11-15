import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlayerProvider, usePlayer } from '../context/PlayerContext';
import App from '../App';

declare const jsdom: { reconfigure(opts: { url: string }): void };

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let consent: (name: string) => void;

function ShowId() {
  const { playerId, giveConsent } = usePlayer();
  consent = giveConsent;
  return <p data-testid="id">{playerId}</p>;
}

function renderPlayer() {
  render(<PlayerProvider><ShowId /></PlayerProvider>);
  return screen.getByTestId('id').textContent;
}

const accept = () => act(() => consent('Ana'));
const playerCookies = () => document.cookie.split('; ').filter((c) => /^ttt_/.test(c));

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearCookies();
  jsdom.reconfigure({ url: 'http://localhost:3000/' });
});

describe('identidade do jogador na web', () => {
  it('gera o id com crypto.randomUUID e só o grava no cookie quando o aviso é aceito', () => {
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('11111111-2222-4333-8444-555555555555');
    expect(renderPlayer()).toBe('11111111-2222-4333-8444-555555555555');
    expect(playerCookies()).toEqual([]);

    accept();
    expect(document.cookie).toContain('ttt_player_id=11111111-2222-4333-8444-555555555555');
    expect(document.cookie).toContain('ttt_player=Ana');
    expect(document.cookie).toContain('ttt_consent=true');
  });

  it('uma partida local até o fim, sem aceite, não grava cookie', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
    window.history.pushState({}, '', '/local');
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Jogar' }));
    // X: 1, 2, 3 (top row) · O: 4, 5
    for (const cell of [1, 4, 2, 5, 3]) await user.click(screen.getByRole('button', { name: `Célula ${cell}: vazia` }));
    expect(await screen.findByRole('button', { name: 'Jogar novamente' })).toBeInTheDocument();
    expect(playerCookies()).toEqual([]);
  });

  it('sem crypto.randomUUID (HTTP sem contexto seguro) gera um UUID v4 com getRandomValues', () => {
    const real = crypto;
    const getRandomValues = vi.fn(<T extends ArrayBufferView>(a: T) => real.getRandomValues(a as never) as T);
    vi.stubGlobal('crypto', { getRandomValues });
    expect(renderPlayer()).toMatch(UUID_V4);
    expect(getRandomValues).toHaveBeenCalled();
  });

  it('preserva o id antigo que já está no cookie, sem aceite, e o reutiliza no aceite', () => {
    document.cookie = 'ttt_player_id=abc123-legacy-id; path=/';
    const randomUUID = vi.spyOn(crypto, 'randomUUID');
    expect(renderPlayer()).toBe('abc123-legacy-id');
    expect(randomUUID).not.toHaveBeenCalled();
    accept();
    expect(document.cookie).toContain('ttt_player_id=abc123-legacy-id');
  });

  it('aceite antigo sem cookie de id: grava o id e ele fica estável entre as cargas', () => {
    document.cookie = 'ttt_consent=true; path=/';
    document.cookie = 'ttt_player=Ana; path=/';
    const first = renderPlayer();
    expect(document.cookie).toContain(`ttt_player_id=${first}`);
    cleanup();
    expect(renderPlayer()).toBe(first);
  });

  it('marca os cookies como Secure só quando a página é HTTPS', () => {
    const writes: string[] = [];
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')!;
    vi.spyOn(document, 'cookie', 'set').mockImplementation((v: string) => {
      writes.push(v);
      desc.set!.call(document, v);
    });

    renderPlayer();
    expect(writes).toEqual([]);
    accept();
    expect(writes).toHaveLength(3);
    for (const w of writes) expect(w).not.toMatch(/Secure/);

    cleanup();
    clearCookies();
    writes.length = 0;
    jsdom.reconfigure({ url: 'https://velha-infinita.vercel.app/' });
    renderPlayer();
    accept();
    expect(writes).toHaveLength(3);
    for (const w of writes) expect(w).toMatch(/; Secure$/);
  });
});
