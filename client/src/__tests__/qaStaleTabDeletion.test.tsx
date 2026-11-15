import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// QA, rodada 2 E2E (S2 / base legal C5): a exclusão feita em OUTRA aba apaga o Player no servidor e os cookies
// deste navegador. Uma aba que já estava aberta na ranqueada continua com o consentimento e o id antigos na
// memória; se ela entra na fila com o id excluído, o fim da partida recria o Player (visto E2E: GET /api/player/<id
// antigo> voltou a 200 e o apelido voltou ao ranking público, sem cookie para excluir de novo pelo site).
// Fronteiras simuladas: fetch e socket.io-client, como em qaConsentRound2.test.tsx.
const sock = vi.hoisted(() => ({ io: vi.fn(), emit: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: (...a: unknown[]) => sock.io(...a) }));

const fetchMock = vi.fn();

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

const cookie = (name: string) =>
  document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1];

beforeEach(() => {
  clearCookies();
  sock.emit.mockReset();
  sock.io.mockReset();
  sock.io.mockImplementation(() => ({ on: vi.fn(), emit: sock.emit, removeAllListeners: vi.fn(), disconnect: vi.fn() }));
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    if (String(url).includes('/leaderboard')) return Promise.resolve(new Response('[]'));
    if (String(url).includes('/api/player/')) return Promise.resolve(new Response('{}', { status: 404 }));
    return Promise.resolve(new Response('{}', { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
});

describe('exclusão feita em outra aba', () => {
  it('a aba antiga não entra na fila ranqueada com o id que acabou de ser excluído', async () => {
    // Mesmo caminho do E2E: /ranqueado → aviso → aceitar no Perfil → volta à ranqueada.
    window.history.pushState({}, '', '/ranqueado');
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'Ler o aviso e aceitar' }));
    await user.type(await screen.findByPlaceholderText('Como quer ser chamado?'), 'Stale');
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    const search = await screen.findByRole('button', { name: 'Procurar partida ranqueada' });
    const deletedId = cookie('ttt_player_id');
    expect(deletedId).toBeTruthy();

    // Mesmo efeito da outra aba depois do 204: cookies ttt_* apagados neste navegador.
    clearCookies();
    await user.click(search);

    // Ou a aba percebe que o aceite sumiu e não entra na fila, ou entra com outro id: nunca com o excluído.
    const rankedIds = sock.emit.mock.calls
      .filter(([event]) => event === 'join_ranked_queue')
      .map(([, payload]) => (payload as { playerId?: string }).playerId);
    expect(rankedIds).not.toContain(deletedId);
  });
});
