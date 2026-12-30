import { useState, useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { GameState, createInitialState } from '../utils/gameLogic';
import { serverOrigin } from '../services/api';
import { usePlayer, readConsentedId } from '../context/PlayerContext';
import { useI18n } from '../i18n/I18nContext';

export type MatchPhase = 'idle' | 'searching' | 'waiting' | 'playing' | 'ended';
export type RematchState = 'idle' | 'waiting' | 'opponent_wants';
type Symbol = 'X' | 'O';
/** 'abandoned': left mid-game (you win) · 'left': left after the game ended */
export type OpponentLeft = 'abandoned' | 'left' | null;

export interface EloChange {
  newElo: number;
  delta: number;
  /** Placement games played so far, after this one (absent once placed) */
  placement?: { played: number; total: number };
}

export type BotLevel = 'easy' | 'medium' | 'hard' | 'insane';
const BOT_LEVELS: readonly string[] = ['easy', 'medium', 'hard', 'insane'];

/** Placement game being played: `game` of `total`. */
export interface PlacementGame {
  game: number;
  total: number;
}

function placementGameOf(value: unknown): PlacementGame | null {
  const p = value as Partial<PlacementGame> | null;
  return p && Number.isInteger(p.game) && Number.isInteger(p.total) ? { game: p.game!, total: p.total! } : null;
}

/**
 * Owns one socket connection for the lifetime of the page that uses it and
 * exposes the online match state machine shared by the online modes
 * (room with a friend, quick match and ranked).
 *
 * The socket is disconnected on unmount, so leaving the page mid-game ends
 * the match on the server (the opponent wins by abandonment) instead of
 * leaving a ghost player in the room.
 *
 * Every join re-checks the consent cookies first (another tab may have deleted the data).
 */
export function useMatchSocket() {
  const { confirmConsent, markProfile } = usePlayer();
  const { t } = useI18n();
  // The socket handlers are attached once; they read the current language through this ref.
  const tRef = useRef(t);
  tRef.current = t;
  const socketRef = useRef<Socket | null>(null);
  const phaseRef = useRef<MatchPhase>('idle');
  const rankedRef = useRef(false);
  // "Desistir" in a ranked game: the elo_update is still on its way when the player may already leave the page.
  const awaitingEloRef = useRef(false);

  const [phase, setPhaseState] = useState<MatchPhase>('idle');
  const [mySymbol, setMySymbol] = useState<Symbol | null>(null);
  const [opponentName, setOpponentName] = useState('');
  /** Set when the opponent is the CPU of a ranked placement game. */
  const [opponentBot, setOpponentBot] = useState<BotLevel | null>(null);
  const [placement, setPlacement] = useState<PlacementGame | null>(null);
  const [gameState, setGameState] = useState<GameState>(createInitialState);
  const [roomCode, setRoomCode] = useState('');
  const [queuePosition, setQueuePosition] = useState(1);
  const [rematchState, setRematchState] = useState<RematchState>('idle');
  const [opponentLeft, setOpponentLeft] = useState<OpponentLeft>(null);
  const [eloChange, setEloChange] = useState<EloChange | null>(null);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [waking, setWaking] = useState(false);

  const setPhase = useCallback((p: MatchPhase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const resetMatch = useCallback(() => {
    setPhase('idle');
    setMySymbol(null);
    setOpponentName('');
    setOpponentBot(null);
    setPlacement(null);
    setGameState(createInitialState());
    setRoomCode('');
    setRematchState('idle');
    setOpponentLeft(null);
    setEloChange(null);
  }, [setPhase]);

  useEffect(() => {
    const s = io(serverOrigin, { transports: ['websocket', 'polling'] });
    socketRef.current = s;

    // socket.io keeps retrying on connect_error; the "Conectando…"/waking notice covers that wait.
    s.on('connect', () => setConnected(true));
    s.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') return;
      setConnected(false);
      // The server drops rooms and queues of a disconnected socket, so there is
      // nothing to resume — go back to the start of the flow.
      if (phaseRef.current !== 'idle') {
        resetMatch();
        setError(tRef.current.match.connectionLost);
      }
    });

    s.on('room_created', (code: string) => {
      setRoomCode(code);
      setPhase('waiting');
    });
    s.on('queue_joined', ({ position }: { position: number }) => setQueuePosition(position));
    s.on('queue_timeout', () => {
      setError(tRef.current.match.queueTimeout);
      setPhase('idle');
    });
    s.on('queue_left', () => setPhase('idle'));

    s.on('game_start', (data: { symbol: Symbol; opponentName?: string; opponentBot?: unknown; placement?: unknown }) => {
      setMySymbol(data.symbol);
      setOpponentName(data.opponentName ?? '');
      setOpponentBot(typeof data.opponentBot === 'string' && BOT_LEVELS.includes(data.opponentBot) ? (data.opponentBot as BotLevel) : null);
      setPlacement(placementGameOf(data.placement));
      setGameState(createInitialState());
      setRematchState('idle');
      setOpponentLeft(null);
      setEloChange(null);
      setPhase('playing');
    });

    s.on('game_update', (state: GameState) => {
      setGameState(state);
      if (state.winner) setPhase('ended');
    });

    s.on('elo_update', (data: EloChange) => {
      awaitingEloRef.current = false;
      setEloChange(data);
      markProfile();
    });

    s.on('opponent_left', ({ winner }: { winner: Symbol | null }) => {
      if (winner) setGameState((prev) => ({ ...prev, winner, fadingCell: null }));
      setOpponentLeft(winner ? 'abandoned' : 'left');
      setRematchState('idle');
      setPhase('ended');
    });

    s.on('rematch_requested', () => setRematchState('opponent_wants'));
    s.on('rematch_expired', () => setRematchState('idle'));

    s.on('error', (msg: string) => {
      setError(tRef.current.match.serverErrors[msg] ?? msg);
      if (phaseRef.current === 'searching') setPhase('idle');
    });

    return () => {
      s.removeAllListeners();
      socketRef.current = null;
      // Leaving a ranked game mid-way is an abandon: stay connected for the server's elo_update, so the next
      // screen reads the new ELO. Not when the consent is gone (data deleted): then there is nothing to wait for.
      const abandoning = rankedRef.current && phaseRef.current === 'playing';
      if ((abandoning || awaitingEloRef.current) && readConsentedId()) {
        const done = () => { clearTimeout(timer); s.disconnect(); };
        const timer = setTimeout(done, 5000);
        s.on('elo_update', () => { markProfile(); done(); });
        if (abandoning) s.emit('leave_room');
      } else {
        s.disconnect();
      }
    };
  }, [setPhase, resetMatch, markProfile]);

  // Free-tier server sleeps when idle: after 5 s without a connection, say it is waking up.
  useEffect(() => {
    if (connected) {
      setWaking(false);
      return;
    }
    const t = setTimeout(() => setWaking(true), 5000);
    return () => clearTimeout(t);
  }, [connected]);

  // Server messages like "Não é sua vez." should not stay on screen forever.
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(''), 5000);
    return () => clearTimeout(t);
  }, [error]);

  const emit = useCallback((event: string, payload?: unknown) => {
    socketRef.current?.emit(event, payload);
  }, []);

  const createRoom = useCallback((name: string, symbol: Symbol) => {
    if (!confirmConsent()) return;
    setError('');
    rankedRef.current = false;
    emit('create_room', { name, symbol });
  }, [emit, confirmConsent]);

  const joinRoom = useCallback((code: string, name: string) => {
    if (!confirmConsent()) return;
    setError('');
    rankedRef.current = false;
    emit('join_room', { code: code.trim().toUpperCase(), name });
  }, [emit, confirmConsent]);

  const search = useCallback(
    (queue: 'quickmatch' | 'ranked', payload: { name: string; symbol: Symbol; playerId?: string }) => {
      if (!confirmConsent()) return;
      setError('');
      rankedRef.current = queue === 'ranked';
      setQueuePosition(1);
      setPhase('searching');
      emit(queue === 'ranked' ? 'join_ranked_queue' : 'join_queue', payload);
    },
    [emit, setPhase, confirmConsent],
  );

  const cancelSearch = useCallback(() => {
    emit('leave_queue');
    setPhase('idle');
  }, [emit, setPhase]);

  const isMyTurn = phase === 'playing' && mySymbol === gameState.currentPlayer;

  const move = useCallback((index: number) => {
    if (isMyTurn) emit('make_move', index);
  }, [emit, isMyTurn]);

  const requestRematch = useCallback(() => {
    emit('request_rematch');
    setRematchState('waiting');
  }, [emit]);

  /** Leave the current room (or waiting room) and go back to the start */
  const leave = useCallback(() => {
    if (rankedRef.current && phaseRef.current === 'playing') awaitingEloRef.current = true;
    emit('leave_room');
    resetMatch();
  }, [emit, resetMatch]);

  return {
    phase,
    mySymbol,
    opponentName,
    opponentBot,
    placement,
    gameState,
    roomCode,
    queuePosition,
    rematchState,
    opponentLeft,
    eloChange,
    error,
    connectionNotice: connected ? '' : waking ? t.match.waking : t.match.connecting,
    isMyTurn,
    createRoom,
    joinRoom,
    search,
    cancelSearch,
    move,
    requestRematch,
    leave,
  };
}

export type MatchSocket = ReturnType<typeof useMatchSocket>;
