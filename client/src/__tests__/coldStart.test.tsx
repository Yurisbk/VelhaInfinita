import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import QuickMatch from '../pages/QuickMatch';
import { PlayerProvider } from '../context/PlayerContext';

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

const CONNECTING = 'Conectando…';
const WAKING = 'O servidor está acordando, isso pode levar até 1 minuto';

beforeEach(() => {
  vi.useFakeTimers();
  socket.handlers = {};
  render(<MemoryRouter><PlayerProvider><QuickMatch /></PlayerProvider></MemoryRouter>);
});

afterEach(() => vi.useRealTimers());

describe('aviso de cold start nas telas online', () => {
  it('mostra "Conectando…" e, após 5 s sem conexão, avisa que o servidor está acordando', () => {
    expect(screen.getByRole('status')).toHaveTextContent(CONNECTING);

    act(() => { socket.fire('connect_error', new Error('timeout')); vi.advanceTimersByTime(4999); });
    expect(screen.getByRole('status')).toHaveTextContent(CONNECTING);

    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole('status')).toHaveTextContent(WAKING);
  });

  it('conectar limpa o aviso, mesmo depois do servidor acordando', () => {
    act(() => { vi.advanceTimersByTime(5000); });
    act(() => { socket.fire('connect'); });
    expect(screen.queryByText(WAKING)).not.toBeInTheDocument();
    expect(screen.queryByText(CONNECTING)).not.toBeInTheDocument();
  });

  it('se a conexão cai depois, volta a mostrar "Conectando…"', () => {
    act(() => { socket.fire('connect'); });
    act(() => { socket.fire('disconnect', 'transport close'); });
    expect(screen.getByRole('status')).toHaveTextContent(CONNECTING);
  });
});
