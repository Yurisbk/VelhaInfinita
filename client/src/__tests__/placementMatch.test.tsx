import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import OnlineMatch from '../components/OnlineMatch';
import { MatchSocket } from '../hooks/useMatchSocket';
import { createInitialState } from '../utils/gameLogic';

afterEach(cleanup);

function fakeMatch(over: Partial<MatchSocket>): MatchSocket {
  return {
    phase: 'ended',
    mySymbol: 'X',
    opponentName: 'CPU',
    opponentBot: null,
    placement: null,
    gameState: { ...createInitialState(), winner: 'X' },
    roomCode: '',
    queuePosition: 1,
    rematchState: 'idle',
    opponentLeft: null,
    eloChange: null,
    error: '',
    connectionNotice: '',
    isMyTurn: false,
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    search: vi.fn(),
    cancelSearch: vi.fn(),
    move: vi.fn(),
    requestRematch: vi.fn(),
    leave: vi.fn(),
    ...over,
  };
}

describe('Partida de classificação', () => {
  it('contra a CPU: mostra o nível, o número da partida, o aviso e o progresso, sem revanche', () => {
    render(
      <OnlineMatch
        myName="Ana"
        match={fakeMatch({
          opponentBot: 'hard',
          placement: { game: 2, total: 5 },
          eloChange: { newElo: 1046, delta: 46, placement: { played: 2, total: 5 } },
        })}
      />,
    );
    expect(screen.getByText('vs CPU · Difícil')).toBeInTheDocument();
    expect(screen.getByText('Partida de classificação 2 de 5')).toBeInTheDocument();
    expect(screen.getByText(/esta partida de classificação é contra a CPU/)).toBeInTheDocument();
    expect(screen.getByText('Classificação: 2 de 5')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revanche' })).not.toBeInTheDocument();
  });

  it('a 5ª partida avisa que o jogador entrou no ranking', () => {
    render(
      <OnlineMatch
        myName="Ana"
        match={fakeMatch({
          opponentBot: 'medium',
          placement: { game: 5, total: 5 },
          eloChange: { newElo: 1010, delta: 10, placement: { played: 5, total: 5 } },
        })}
      />,
    );
    expect(screen.getByText('Classificação concluída! Você entrou no ranking.')).toBeInTheDocument();
  });

  it('em classificação contra uma pessoa: sem aviso de CPU e com revanche', () => {
    render(
      <OnlineMatch
        myName="Ana"
        match={fakeMatch({ opponentName: 'Beto', placement: { game: 1, total: 5 } })}
      />,
    );
    expect(screen.getByText('vs Beto')).toBeInTheDocument();
    expect(screen.queryByText(/contra a CPU/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revanche' })).toBeInTheDocument();
  });
});
