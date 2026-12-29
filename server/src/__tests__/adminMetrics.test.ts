/**
 * Admin metrics: São Paulo days, persisted daily counters, period aggregations and the
 * matchmaking / friend-room outcomes they are fed with.
 */

import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import http from 'http';
import { dayKey, lastDays, startOfDay } from '../utils/day';

process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'test-admin-secret';
process.env.FRONTEND_URL = 'http://localhost:5173';

let mongod: MongoMemoryServer;
let serverAddress: string;
let httpServer: http.Server;
const sockets: ClientSocket[] = [];

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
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

async function dashboard(days?: number) {
  const res = await request(serverAddress)
    .get(`/api/admin/dashboard${days === undefined ? '' : `?days=${days}`}`)
    .set('x-admin-password', 'test-admin-secret');
  expect(res.status).toBe(200);
  return res.body;
}

async function dailyTotals(): Promise<Record<string, number>> {
  return (await dashboard(1)).mongo.period.daily.totals;
}

describe('São Paulo days', () => {
  // 02:30 UTC on Dec 30 is still 23:30 on Dec 29 in São Paulo.
  const lateNight = new Date('2026-12-30T02:30:00Z');

  it('dayKey uses the São Paulo date', () => {
    expect(dayKey(lateNight)).toBe('2026-12-29');
    expect(dayKey(new Date('2026-12-30T03:00:00Z'))).toBe('2026-12-30');
  });

  it('startOfDay is 00:00 in São Paulo', () => {
    expect(startOfDay(0, lateNight).toISOString()).toBe('2026-12-29T03:00:00.000Z');
    expect(startOfDay(6, lateNight).toISOString()).toBe('2026-12-23T03:00:00.000Z');
  });

  it('lastDays lists the days oldest first, ending today', () => {
    expect(lastDays(3, lateNight)).toEqual(['2026-12-27', '2026-12-28', '2026-12-29']);
  });
});

describe('daily counters', () => {
  it('flushes with $inc, adds up across flushes and keeps the highest peak', async () => {
    const { countDaily, noteDailyPeak, flushDailyStats } = await import('../utils/dailyStats');
    const { DailyStat } = await import('../models/DailyStat');
    const day = '2001-01-01';
    const at = new Date(`${day}T12:00:00-03:00`);

    countDaily('server_starts', 1, at);
    noteDailyPeak(5, at);
    await flushDailyStats();
    countDaily('server_starts', 2, at);
    noteDailyPeak(3, at);
    await flushDailyStats();

    const doc = await DailyStat.findOne({ day }).lean();
    expect(doc?.c.server_starts).toBe(3);
    expect(doc?.peakConnections).toBe(5);
  });
});

describe('GET /api/admin/dashboard periods', () => {
  beforeAll(async () => {
    const { GameRecord } = await import('../models/GameRecord');
    const today10h = new Date(`${dayKey()}T10:00:00-03:00`);
    const yesterday2330 = new Date(startOfDay(1).getTime() + 23.5 * 3600 * 1000);
    const base = { moves: [], updatedAt: new Date() };
    await GameRecord.collection.insertMany([
      { ...base, mode: 'online', winner: 'X', abandoned: false, durationSeconds: 60, moves: [0, 1, 2, 3, 4, 5, 6], createdAt: yesterday2330 },
      { ...base, mode: 'ranked', winner: 'O', abandoned: true, durationSeconds: 4, moves: [0, 1], createdAt: today10h },
      { ...base, mode: 'ranked', winner: 'O', abandoned: false, durationSeconds: 100, moves: [0, 1, 2, 3, 4, 5, 6, 7, 8], createdAt: today10h },
      { ...base, mode: 'cpu', winner: 'X', humanWon: true, difficulty: 'easy', durationSeconds: 20, createdAt: today10h },
      { ...base, mode: 'cpu', winner: 'X', humanWon: false, difficulty: 'easy', durationSeconds: 20, createdAt: today10h },
      { ...base, mode: 'cpu', winner: 'O', humanWon: true, difficulty: 'hard', durationSeconds: 20, createdAt: today10h },
      { ...base, mode: 'local', winner: 'X', durationSeconds: 30, createdAt: new Date(Date.now() - 40 * 86_400_000) },
    ]);
  });

  it('rejects a period outside 1, 7, 30, 90', async () => {
    const res = await request(serverAddress).get('/api/admin/dashboard?days=5').set('x-admin-password', 'test-admin-secret');
    expect(res.status).toBe(400);
  });

  it('defaults to 7 São Paulo days, chronological and zero-filled', async () => {
    const { period } = (await dashboard()).mongo;
    expect(period.days).toBe(7);
    expect(period.perDay.map((d: { day: string }) => d.day)).toEqual(lastDays(7));
    expect(period.daily.perDay).toHaveLength(7);
    expect(period.perHour).toHaveLength(24);
  });

  it('groups by São Paulo day and hour', async () => {
    const { period } = (await dashboard(7)).mongo;
    const yesterday = period.perDay.find((d: { day: string }) => d.day === dayKey(startOfDay(1)));
    expect(yesterday.byMode.online).toBe(1);
    expect(period.perHour[23]).toBe(1);
    expect(period.perHour[10]).toBe(5);
  });

  it('keeps abandoned games out of averages and of the X vs O count, and the CPU out of X vs O', async () => {
    const { period } = (await dashboard(7)).mongo;
    expect(period.games).toBe(6);
    const ranked = period.byMode.find((b: { mode: string }) => b.mode === 'ranked');
    expect(ranked).toEqual({ mode: 'ranked', count: 2, abandoned: 1, avgDuration: 100, avgMoves: 9 });
    expect(period.winners).toEqual({ X: 1, O: 1 });
  });

  it('splits the CPU win rate by the symbol the human played', async () => {
    const { period } = (await dashboard(7)).mongo;
    const easy = period.cpu.find((c: { difficulty: string }) => c.difficulty === 'easy');
    expect(easy).toEqual({ difficulty: 'easy', total: 2, humanWins: 1, asX: { total: 1, humanWins: 1 }, asO: { total: 1, humanWins: 0 } });
    const hard = period.cpu.find((c: { difficulty: string }) => c.difficulty === 'hard');
    expect(hard.asO).toEqual({ total: 1, humanWins: 1 });
  });

  it('a longer period reaches older games', async () => {
    expect((await dashboard(90)).mongo.period.games).toBe(7);
    expect((await dashboard(1)).mongo.period.perDay).toHaveLength(1);
  });

  it('buckets ranked players by ELO and by games played', async () => {
    const { Player } = await import('../models/Player');
    await Player.create([
      { playerId: 'bucket-player-1', name: 'A', elo: 1016, rankedWins: 1, rankedLosses: 0 },
      { playerId: 'bucket-player-2', name: 'B', elo: 870, rankedWins: 2, rankedLosses: 10 },
      { playerId: 'bucket-player-3', name: 'C', elo: 1000, rankedWins: 0, rankedLosses: 0 },
    ]);
    const { ranked } = (await dashboard(7)).mongo.period;
    const count = (rows: { label: string; count: number }[], label: string) => rows.find((r) => r.label === label)?.count;
    expect(count(ranked.eloDistribution, '1000–1049')).toBe(1);
    expect(count(ranked.eloDistribution, '< 900')).toBe(1);
    expect(count(ranked.gamesPerPlayer, '1')).toBe(1);
    expect(count(ranked.gamesPerPlayer, '10–24')).toBe(1);
    expect(ranked.active).toBe(2);
    expect(ranked.newPlayers).toBe(2);
    await Player.deleteMany({ playerId: /^bucket-player-/ });
  });
});

describe('matchmaking and friend-room outcomes', () => {
  it('counts instant and waited matches, the wait, and searches given up', async () => {
    const before = await dailyTotals();
    const a = await connect();
    const b = await connect();
    a.emit('join_queue', { name: 'A', symbol: 'X' });
    await once(a, 'queue_joined');
    const started = once(a, 'game_start');
    b.emit('join_queue', { name: 'B', symbol: 'O' });
    await started;

    const c = await connect();
    c.emit('join_queue', { name: 'C', symbol: 'X' });
    await once(c, 'queue_joined');
    c.emit('leave_queue');
    await once(c, 'queue_left');

    const body = await dashboard(1);
    const after = body.mongo.period.daily.totals;
    const delta = (k: string) => (after[k] ?? 0) - (before[k] ?? 0);
    expect(delta('mm_quickmatch_instant')).toBe(1);
    expect(delta('mm_quickmatch_matched')).toBe(1);
    expect(delta('mm_quickmatch_wait_count')).toBe(1);
    expect(delta('mm_quickmatch_cancelled')).toBe(1);
    expect(delta('socket_connections')).toBe(3);
    expect(body.mongo.period.daily.peakConnections).toBeGreaterThanOrEqual(3);
    expect(body.prometheus.matchmakingSearches.quickmatch).toMatchObject({ instant: 1, matched: 1, cancelled: 1 });
    expect(body.prometheus.peakConnections).toBeGreaterThanOrEqual(3);
  });

  it('a queued player who disconnects counts as cancelled', async () => {
    const before = await dailyTotals();
    const a = await connect();
    a.emit('join_ranked_queue', { name: 'A', symbol: 'X', playerId: 'disconnect-test-player' });
    await once(a, 'queue_joined');
    a.disconnect();
    await wait(100);
    const after = await dailyTotals();
    expect((after.mm_ranked_cancelled ?? 0) - (before.mm_ranked_cancelled ?? 0)).toBe(1);
  });

  it('counts rooms created, joined, and joins with a wrong code or a full room', async () => {
    const before = await dailyTotals();
    const host = await connect();
    const guest = await connect();
    const late = await connect();
    host.emit('create_room', { name: 'Host', symbol: 'X' });
    const code = await once<string>(host, 'room_created');

    guest.emit('join_room', { code: 'ZZZZ', name: 'Guest' });
    await once(guest, 'error');
    const started = once(guest, 'game_start');
    guest.emit('join_room', { code, name: 'Guest' });
    await started;
    late.emit('join_room', { code, name: 'Late' });
    await once(late, 'error');

    const after = await dailyTotals();
    const delta = (k: string) => (after[k] ?? 0) - (before[k] ?? 0);
    expect(delta('rooms_created')).toBe(1);
    expect(delta('rooms_joined')).toBe(1);
    expect(delta('room_join_full')).toBe(1);
    // 'ZZZZ' can collide with a real code only if that room exists; none does here.
    expect(delta('room_join_not_found')).toBe(1);
  });
});

describe('in-memory HTTP and access summaries', () => {
  it('reports latency per route', async () => {
    await request(serverAddress).get('/api/health');
    const { prometheus } = await dashboard();
    expect(prometheus.httpLatency['/api/health']).toMatchObject({ count: expect.any(Number), avgMs: expect.any(Number) });
    expect(prometheus.httpLatency['/api/health'].p95Ms).not.toBeUndefined();
  });

  it('the admin panel polling stays out of the access log', async () => {
    await request(serverAddress).get('/api/health');
    for (let i = 0; i < 3; i++) await dashboard();
    const body = await dashboard();
    expect(body.recentAccesses.length).toBeGreaterThan(0);
    expect(body.recentAccesses.some((a: { route: string }) => a.route.startsWith('/api/admin'))).toBe(false);
    expect(body.accessSummary.total).toBe(body.recentAccesses.length);
    expect(Object.values(body.accessSummary.byCountry).reduce((x: number, y) => x + (y as number), 0)).toBe(body.accessSummary.total);
  });
});
