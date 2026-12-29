import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { PlayerProvider } from '../context/PlayerContext';
import Perfil from '../pages/Perfil';
import ExcluirDados from '../pages/ExcluirDados';

const OLD_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ERROR = 'Não foi possível excluir agora. Tente de novo.';

function cookies() {
  return Object.fromEntries(document.cookie.split('; ').filter(Boolean).map((c) => c.split('=')));
}

function renderPerfil(path = '/perfil') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <PlayerProvider>
        <Routes>
          <Route path="/" element={<p>Tela inicial</p>} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/excluir-dados" element={<ExcluirDados />} />
        </Routes>
      </PlayerProvider>
    </MemoryRouter>,
  );
}

async function confirmDeletion() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Excluir meus dados' }));
  await user.click(screen.getByRole('button', { name: 'Sim, excluir' }));
}

beforeEach(() => {
  document.cookie = `ttt_player_id=${OLD_ID}; path=/`;
  document.cookie = 'ttt_player=Yuri; path=/';
  document.cookie = 'ttt_consent=true; path=/';
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const name of ['ttt_player_id', 'ttt_player', 'ttt_consent']) document.cookie = `${name}=; max-age=0; path=/`;
});

describe('Excluir meus dados (Perfil)', () => {
  it('pede confirmação antes de chamar o servidor', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderPerfil();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Excluir meus dados' }));
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('button', { name: 'Sim, excluir' })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com 204 apaga os cookies do jogador e volta ao início', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    renderPerfil();

    await confirmDeletion();

    expect(await screen.findByText('Tela inicial')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/player/${OLD_ID}`, { method: 'DELETE' });
    const c = cookies();
    expect(c.ttt_player).toBeUndefined();
    expect(c.ttt_consent).toBeUndefined();
    expect(c.ttt_player_id).not.toBe(OLD_ID);
  });

  it.each([400, 404, 429, 500])('com %i mantém os cookies e mostra o erro', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })));
    renderPerfil();

    await confirmDeletion();

    expect(await screen.findByRole('alert')).toHaveTextContent(ERROR);
    expect(cookies()).toMatchObject({ ttt_player_id: OLD_ID, ttt_player: 'Yuri', ttt_consent: 'true' });
  });

  it('com erro de rede mantém os cookies e mostra o erro', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderPerfil();

    await confirmDeletion();

    expect(await screen.findByRole('alert')).toHaveTextContent(ERROR);
    expect(cookies()).toMatchObject({ ttt_player_id: OLD_ID, ttt_player: 'Yuri', ttt_consent: 'true' });
  });

  it('desabilita o botão enquanto a exclusão está em andamento', async () => {
    let respond!: (r: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => { respond = r; })));
    renderPerfil();

    await confirmDeletion();

    expect(screen.getByRole('button', { name: 'Excluindo…' })).toBeDisabled();
    respond(new Response(null, { status: 500 }));
    expect(await screen.findByRole('alert')).toHaveTextContent(ERROR);
  });

  it('antes do aceite (id só em memória) não chama o servidor e só volta ao início', async () => {
    for (const name of ['ttt_player_id', 'ttt_player', 'ttt_consent']) document.cookie = `${name}=; max-age=0; path=/`;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderPerfil('/excluir-dados');

    await confirmDeletion();

    expect(await screen.findByText('Tela inicial')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.cookie).toBe('');
  });

  it('cookie de id antigo sem aceite ainda pede a exclusão ao servidor', async () => {
    document.cookie = 'ttt_consent=; max-age=0; path=/';
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    renderPerfil('/excluir-dados');

    await confirmDeletion();

    expect(await screen.findByText('Tela inicial')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/player/${OLD_ID}`, { method: 'DELETE' });
  });
});
