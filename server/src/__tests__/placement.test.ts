/**
 * Ranked placement: the first 5 ranked games. Alone in the queue, a player in placement gets the CPU (shown as a bot),
 * at a level that follows their results; placement moves the ELO with K 64; only placed players are ranked; a placed
 * player never meets the CPU.
 */

import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import http from 'http';
import { chooseMove } from '../utils/aiLogic';
import { GameState } from '../utils/gameLogic';

process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'test-admin-secret';
process.env.FRONTEND_URL = 'http://localhost:5173';

let mongod: MongoMemoryServer;
let serverAddress: string;
let httpServer: http.Server;
const sockets: ClientSocket[] = [];

type Start = { symbol: 'X' | 'O'; opponentName?: string; opponentBot?: string; placement?: { game: number; total: number } };
type Elo = { newElo: number; delta: number; placement?: { played: number; total: number } };

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  const { timings } = await import('../sockets/gameSocket');
  Object.assign(timings, { botFallbackMs: 300, botMoveMinMs: 10, botMoveMaxMs: 20, queueTimeoutMs: 1_500 });
  const { server } = await import('../app');
  httpServer = server;
  await new Promise<void>((resolve) => server.listen(0, () => resolve()));
  serverAddress = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterEach(() => {
  while (sockets.length) sockets.pop()!.disconnect();
});

afterAll(async () => {
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await mongoose.disconnect().catch(() => {});
  await mongod.stop();
});

function connect(): Promise<ClientSocket> {
  return new Promise((resolve) => {
    const s = ioClient(serverAddress, { transports: ['websocket'], forceNew: true });
    sockets.push(s);
    s.on('connect', () => resolve(s));
  });
}

function once<T = unknown>(s: ClientSocket, event: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs);
    s.once(event, (data: T) => { clearTimeout(t); resolve(data); });
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Joins the ranked queue and waits for the game; `initial` is the first board, sent right after game_start. */
async function searchRanked(playerId: string, symbol: 'X' | 'O' = 'X', name = 'Novato') {
  const s = await connect();
  const started = once<Start>(s, 'game_start', 3000);
  const initial = once<GameState>(s, 'game_update', 3000);
  s.emit('join_ranked_queue', { name, symbol, playerId });
  return { s, start: await started, initial: await initial };
}

async function waitFor(cond: () => boolean, timeoutMs = 3000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > end) throw new Error('condition not met');
    await wait(10);
  }
}

/** Plays `s` with the hard AI from `initial` until the game ends; resolves with the final state. */
function playUntilEnd(s: ClientSocket, me: 'X' | 'O', initial: GameState): Promise<GameState> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('game did not end')), 20_000);
    const onUpdate = (state: GameState) => {
      if (state.winner) {
        clearTimeout(t);
        s.off('game_update', onUpdate);
        resolve(state);
      } else if (state.currentPlayer === me) {
        s.emit('make_move', chooseMove(state, 'hard'));
      }
    };
    s.on('game_update', onUpdate);
    onUpdate(initial);
  });
}

const player = (id: string) => request(serverAddress).get(`/api/player/${id}`);

describe('bot level', () => {
  it('climbs one level per win and drops one per loss, starting at medium', async () => {
    const { botLevelFor } = await import('../sockets/gameSocket');
    expect(botLevelFor({ wins: 0, losses: 0 })).toBe('medium');
    expect(botLevelFor({ wins: 1, losses: 0 })).toBe('hard');
    expect(botLevelFor({ wins: 2, losses: 0 })).toBe('insane');
    expect(botLevelFor({ wins: 4, losses: 0 })).toBe('insane');
    expect(botLevelFor({ wins: 0, losses: 1 })).toBe('easy');
    expect(botLevelFor({ wins: 0, losses: 4 })).toBe('easy');
    expect(botLevelFor({ wins: 2, losses: 1 })).toBe('hard');
  });
});

describe('placement against the CPU', () => {
  it('alone in the queue, a new player gets the CPU (medium) as placement game 1 of 5', async () => {
    const { start } = await searchRanked('place-new-alone-01', 'O');
    expect(start).toEqual({ symbol: 'O', opponentName: 'CPU', opponentBot: 'medium', placement: { game: 1, total: 5 } });
  });

  it('the CPU answers each move; giving up is a loss at K 64 against its 1000 rating', async () => {
    const { s, start } = await searchRanked('place-giveup-0001', 'X');
    expect(start.symbol).toBe('X');
    const seen: GameState[] = [];
    s.on('game_update', (st: GameState) => seen.push(st));
    s.emit('make_move', 4);
    await waitFor(() => seen.some((st) => st.board.filter(Boolean).length === 2));
    const afterBot = seen.find((st) => st.board.filter(Boolean).length === 2)!;
    expect(afterBot.currentPlayer).toBe('X');
    expect(afterBot.board[4]).toBe('X');

    const elo = once<Elo>(s, 'elo_update');
    s.emit('leave_room');
    expect(await elo).toEqual({ newElo: 968, delta: -32, placement: { played: 1, total: 5 } });

    const { GameRecord } = await import('../models/GameRecord');
    const record = await GameRecord.findOne({ mode: 'ranked', vsBot: true }).sort({ createdAt: -1 }).lean();
    expect(record).toMatchObject({ vsBot: true, difficulty: 'medium', abandoned: true, winner: 'O' });
  });

  it('after a loss the next CPU is one level easier', async () => {
    const { start } = await searchRanked('place-giveup-0001');
    expect(start).toMatchObject({ opponentBot: 'easy', placement: { game: 2, total: 5 } });
  });

  it('a win against the CPU raises the ELO, and there is no rematch with it', async () => {
    const { s, start, initial } = await searchRanked('place-winner-0001', 'X');
    expect(start.opponentBot).toBe('medium');
    const elo = once<Elo>(s, 'elo_update', 20_000);
    const final = await playUntilEnd(s, 'X', initial);
    expect(final.winner).toBe('X');
    const update = await elo;
    expect(update.delta).toBe(32);
    expect(update.placement).toEqual({ played: 1, total: 5 });

    const refused = once(s, 'rematch_expired', 500);
    s.emit('request_rematch');
    await refused;
  });

  it('two players in placement play each other, not the CPU', async () => {
    const a = await connect();
    const b = await connect();
    const starts = [once<Start>(a, 'game_start'), once<Start>(b, 'game_start')];
    a.emit('join_ranked_queue', { name: 'A', symbol: 'X', playerId: 'place-pair-a-0001' });
    await once(a, 'queue_joined');
    b.emit('join_ranked_queue', { name: 'B', symbol: 'O', playerId: 'place-pair-b-0002' });
    const [sa, sb] = await Promise.all(starts);
    expect(sa).toEqual({ symbol: 'X', opponentName: 'B', placement: { game: 1, total: 5 } });
    expect(sb).toEqual({ symbol: 'O', opponentName: 'A', placement: { game: 1, total: 5 } });
  });

  it('against a placed player, the newcomer moves at K 64 and the placed one at K 32', async () => {
    const { Player } = await import('../models/Player');
    await Player.create({ playerId: 'place-veteran-0001', name: 'Vet', elo: 1000, rankedWins: 3, rankedLosses: 2 });
    const vet = await connect();
    const rookie = await connect();
    const starts = [once<Start>(vet, 'game_start'), once<Start>(rookie, 'game_start')];
    vet.emit('join_ranked_queue', { name: 'Vet', symbol: 'X', playerId: 'place-veteran-0001' });
    await once(vet, 'queue_joined');
    rookie.emit('join_ranked_queue', { name: 'Rookie', symbol: 'O', playerId: 'place-rookie-0002' });
    const [sv, sr] = await Promise.all(starts);
    expect(sv.placement).toBeUndefined();
    expect(sr.placement).toEqual({ game: 1, total: 5 });

    const eloVet = once<Elo>(vet, 'elo_update');
    const eloRookie = once<Elo>(rookie, 'elo_update');
    rookie.emit('leave_room');
    expect(await eloVet).toEqual({ newElo: 1016, delta: 16 });
    expect(await eloRookie).toEqual({ newElo: 968, delta: -32, placement: { played: 1, total: 5 } });
  });
});

describe('after placement', () => {
  it('the 5th placement game puts the player in the ranking', async () => {
    const { Player } = await import('../models/Player');
    await Player.create({ playerId: 'place-fourth-0001', name: 'Quase', elo: 1000, rankedWins: 2, rankedLosses: 2 });

    const before = await player('place-fourth-0001');
    expect(before.body).toMatchObject({ placement: { played: 4, total: 5 } });
    expect(before.body).not.toHaveProperty('rank');
    const boardBefore: { name: string }[] = (await request(serverAddress).get('/api/player/leaderboard')).body;
    expect(boardBefore.map((p) => p.name)).not.toContain('Quase');

    const { s, start } = await searchRanked('place-fourth-0001', 'X', 'Quase');
    expect(start).toMatchObject({ opponentBot: 'medium', placement: { game: 5, total: 5 } });
    const elo = once<Elo>(s, 'elo_update');
    s.emit('leave_room');
    expect((await elo).placement).toEqual({ played: 5, total: 5 });

    const after = await player('place-fourth-0001');
    expect(after.body.rank).toEqual(expect.any(Number));
    expect(after.body).not.toHaveProperty('placement');
    const board: { name: string }[] = (await request(serverAddress).get('/api/player/leaderboard')).body;
    expect(board.map((p) => p.name)).toContain('Quase');
  });

  it('a placed player alone in the queue never gets the CPU: the search times out', async () => {
    const s = await connect();
    let started = false;
    s.on('game_start', () => { started = true; });
    const timedOut = once(s, 'queue_timeout', 3000);
    s.emit('join_ranked_queue', { name: 'Quase', symbol: 'X', playerId: 'place-fourth-0001' });
    await timedOut;
    expect(started).toBe(false);
  });

  it('the leaderboard and the position only count placed players', async () => {
    const { Player } = await import('../models/Player');
    await Player.create([
      { playerId: 'place-rank-high-01', name: 'Alto', elo: 1500, rankedWins: 1, rankedLosses: 0 },
      { playerId: 'place-rank-mid-002', name: 'Medio', elo: 1400, rankedWins: 4, rankedLosses: 1 },
    ]);
    const board: { name: string }[] = (await request(serverAddress).get('/api/player/leaderboard')).body;
    expect(board.map((p) => p.name)).not.toContain('Alto');
    expect(board[0].name).toBe('Medio');
    expect((await player('place-rank-mid-002')).body.rank).toBe(1);
  });
});

describe('cancelling', () => {
  it('leave_queue before the CPU arrives cancels the placement search', async () => {
    const s = await connect();
    let started = false;
    s.on('game_start', () => { started = true; });
    s.emit('join_ranked_queue', { name: 'Desiste', symbol: 'X', playerId: 'place-cancel-0001' });
    await once(s, 'queue_joined');
    s.emit('leave_queue');
    await once(s, 'queue_left');
    await wait(500);
    expect(started).toBe(false);
  });
});

describe('admin panel', () => {
  it('shows placement CPU games apart and counts players still in placement', async () => {
    const res = await request(serverAddress).get('/api/admin/dashboard?days=1').set('x-admin-password', 'test-admin-secret');
    expect(res.status).toBe(200);
    const modes = res.body.mongo.period.byMode.map((b: { mode: string }) => b.mode);
    expect(modes).toContain('ranked_bot');
    expect(res.body.mongo.inPlacement).toBeGreaterThan(0);
    expect(res.body.mongo.period.daily.totals.mm_ranked_bot).toBeGreaterThan(0);
    expect(res.body.mongo.period.daily.totals.placement_completed).toBeGreaterThanOrEqual(1);
  });
});
