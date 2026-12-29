import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import QuickMatch from '../pages/QuickMatch';
import { PlayerProvider } from '../context/PlayerContext';

// Plan E3-web, decision 6: a drop in the middle of a match keeps "Conexão com o servidor perdida."
// and the screen goes back to "Conectando…" while socket.io reconnects on its own.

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

beforeEach(() => {
  vi.useFakeTimers();
  socket.handlers = {};
  render(<MemoryRouter><PlayerProvider><QuickMatch /></PlayerProvider></MemoryRouter>);
});

afterEach(() => vi.useRealTimers());

describe('queda de conexão no meio da partida (qa)', () => {
  it('mostra "Conexão com o servidor perdida.", sai do tabuleiro e volta a "Conectando…"', () => {
    act(() => {
      socket.fire('connect');
      socket.fire('game_start', { symbol: 'X', opponentName: 'Rival' });
    });
    expect(screen.getByRole('button', { name: 'Célula 1: vazia' })).toBeInTheDocument();

    act(() => { socket.fire('disconnect', 'transport close'); });

    expect(screen.getByRole('alert')).toHaveTextContent('Conexão com o servidor perdida.');
    expect(screen.getByRole('status')).toHaveTextContent('Conectando…');
    expect(screen.queryByRole('button', { name: 'Célula 1: vazia' })).not.toBeInTheDocument();
  });

  it('sair da página por conta própria (io client disconnect) não mostra erro de conexão', () => {
    act(() => {
      socket.fire('connect');
      socket.fire('game_start', { symbol: 'O', opponentName: 'Rival' });
      socket.fire('disconnect', 'io client disconnect');
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
