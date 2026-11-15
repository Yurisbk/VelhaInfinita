import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '../App';

// Socket screens are not rendered here; keep socket.io out of jsdom anyway.
vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), emit: vi.fn(), removeAllListeners: vi.fn(), disconnect: vi.fn() }),
}));

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

function openAt(path: string) {
  window.history.pushState({}, '', path);
  render(<App />);
}

beforeEach(() => {
  clearCookies(); // first visit: no consent, no nickname
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
});

function footerLinks() {
  const nav = screen.getByRole('navigation', { name: 'Informações legais' });
  return within(nav).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]);
}

describe('páginas legais e rodapé (W3)', () => {
  it('/privacidade abre sem consentimento e mostra o controlador pendente', async () => {
    openAt('/privacidade');
    expect(await screen.findByRole('heading', { level: 1, name: 'Política de privacidade' })).toBeInTheDocument();
    expect(screen.queryByText('Bem-vindo à Velha Infinita!')).not.toBeInTheDocument();
    // Without VITE_CONTROLLER_NAME / VITE_CONTACT_EMAIL the page must flag the gap, never invent a value.
    expect(screen.getAllByText('[definir antes de publicar]').length).toBeGreaterThanOrEqual(2);
    for (const link of screen.getAllByRole('link', { name: 'veja como excluir' })) expect(link).toHaveAttribute('href', '/excluir-dados');
  });

  it('/privacidade cobre os pontos que o Play exige para o app', async () => {
    openAt('/privacidade');
    const page = (await screen.findByRole('article')).textContent ?? '';
    for (const fragment of [
      'ttt_player_id',
      'ttt_player',
      'ttt_consent',
      'sempre pede anúncios não personalizados',
      'mencione personalização',
      'App Set ID',
      'ID de publicidade',
      'Remover anúncios',
      'processada pelo Google Play',
      'dados técnicos de diagnóstico',
      'IP completo não é guardado',
      'legítimo interesse',
      'Art. 7º, IX',
      'Art. 7º, I)',
      'Art. 18, § 2º',
      'últimos 500 acessos',
      'IP anonimizado',
      'criado quando você aceita',
      'Art. 7º',
      'Art. 18',
      'Art. 33',
      '13 anos',
      'ANPD',
    ]) {
      expect(page, fragment).toContain(fragment);
    }
  });

  it('/excluir-dados abre sem consentimento e oferece o botão de exclusão', async () => {
    openAt('/excluir-dados');
    const article = await screen.findByRole('article');
    expect(within(article).getByRole('heading', { level: 1, name: 'Excluir meus dados' })).toBeInTheDocument();
    expect(within(article).getByRole('button', { name: 'Excluir meus dados' })).toBeInTheDocument();
  });

  it.each(['/', '/cpu', '/local', '/perfil', '/privacidade', '/excluir-dados'])('%s tem o rodapé com os links legais', async (path) => {
    openAt(path);
    await screen.findByRole('navigation', { name: 'Informações legais' });
    expect(footerLinks()).toEqual([
      ['Política de privacidade', '/privacidade'],
      ['Excluir meus dados', '/excluir-dados'],
    ]);
  });

  it('o aviso LGPD do Perfil linka a política e a exclusão', async () => {
    openAt('/perfil');
    expect(await screen.findByText('Bem-vindo à Velha Infinita!')).toBeInTheDocument();
    const notice = screen.getByText(/Aviso de privacidade/).closest('div')!;
    expect(within(notice).getByRole('link', { name: 'Política de privacidade' })).toHaveAttribute('href', '/privacidade');
    expect(within(notice).getByRole('link', { name: 'Excluir meus dados' })).toHaveAttribute('href', '/excluir-dados');
  });
});
