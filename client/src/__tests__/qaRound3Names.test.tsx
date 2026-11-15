import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// QA E2E, rodada 3, critério (c): o apelido tem de ser o mesmo no app, na web e no servidor.
// No E2E, o oponente e o Top 10 da web já mostram "Ana Bia" (vêm do servidor), mas o cabeçalho da própria
// web mostra o apelido cru, com o preenchedor Hangul visível como um espaço largo ("A    na Bia").
// O valor esperado vem de server/src/utils/sanitizeName.ts (o servidor grava "Ana Bia").

const RAW = 'Aᅟna   Biaㅤ'; // U+115F no meio, três espaços, U+3164 no fim
const SERVER_NAME = 'Ana Bia';

beforeEach(() => {
  for (const c of document.cookie.split('; ').filter(Boolean)) document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apelido com invisíveis e espaços repetidos (web × servidor)', () => {
  it('depois do aceite, o cabeçalho mostra o mesmo apelido que o servidor grava', async () => {
    window.history.pushState({}, '', '/perfil');
    render(<App />);
    const user = userEvent.setup();
    await user.type(await screen.findByPlaceholderText('Como quer ser chamado?'), RAW);
    await user.click(screen.getByRole('button', { name: 'Aceitar e Jogar' }));
    const greeting = await screen.findByRole('link', { name: /^Olá,/ });
    expect(greeting.textContent).toBe(`Olá, ${SERVER_NAME}`);
  });
});
