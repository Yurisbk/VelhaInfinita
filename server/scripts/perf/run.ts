/**
 * S7 performance run — LOCAL ONLY. Starts an in-memory MongoDB, seeds it, boots the
 * built server (dist/index.js, NODE_ENV=test) in a child process and measures SP1–SP4.
 *
 *   npm run build && npm run perf               # 30 s per REST route
 *   npm run perf -- --duration=5                # quick smoke run
 *
 * Exit code 1 when any target is missed.
 */
import { fork, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { performance } from 'perf_hooks';
import autocannon from 'autocannon';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient, Socket } from 'socket.io-client';
import { Player, PLAYED_RANKED } from '../../src/models/Player';
import { GameRecord, GAME_MODES, DIFFICULTIES } from '../../src/models/GameRecord';
import { GameState, applyMove, getValidMoves } from '../../src/utils/gameLogic';

const ROOT = path.resolve(__dirname, '../..');
const DURATION_S = Number(process.argv.find((a) => a.startsWith('--duration='))?.split('=')[1] ?? 30);
const N_PLAYERS = 10_000;
const N_GAMES = 50_000;
const N_DISPOSABLE = 150_000;
const MATCHES = 50;
const ROUNDS = 3;
const THINK_MS = 300; // human-ish pace; also keeps each client under the 20 events / 5 s socket limit
const METRICS_TOKEN = 'perf-metrics-token';
const MB = 1024 * 1024;

// ─── helpers ──────────────────────────────────────────────────────────────────

/** Deterministic PRNG so every run seeds the same data. */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);

interface Summary { n: number; p50: number; p95: number; p99: number; max: number }
function summarize(values: number[]): Summary {
  const s = [...values].sort((a, b) => a - b);
  const at = (p: number) => (s.length ? s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] : NaN);
  const r = (x: number) => Math.round(x * 100) / 100;
  return { n: s.length, p50: r(at(50)), p95: r(at(95)), p99: r(at(99)), max: r(s[s.length - 1] ?? NaN) };
}

const checks: { name: string; ok: boolean; detail: string }[] = [];
function check(name: string, ok: boolean, detail: string): void {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}: ${detail}`);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer().listen(0, () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── seed ─────────────────────────────────────────────────────────────────────

async function seed(): Promise<string[]> {
  const now = Date.now();
  const players = Array.from({ length: N_PLAYERS }, (_, i) => {
    const ranked = i % 2 === 0;
    const games = ranked ? 1 + Math.floor(rand() * 60) : 0;
    const wins = Math.floor(games * rand());
    // ELO only moves in ranked games, so unranked players stay at 1000.
    const elo = ranked ? Math.round(1000 + (rand() + rand() + rand() - 1.5) * 300) : 1000;
    const createdAt = new Date(now - Math.floor(rand() * 90 * 86_400_000));
    return { playerId: `perf-player-${String(i).padStart(6, '0')}`, name: `Jogador ${i}`, elo, rankedWins: wins, rankedLosses: games - wins, createdAt, updatedAt: createdAt };
  });
  await Player.collection.insertMany(players);

  for (let done = 0; done < N_GAMES; done += 10_000) {
    const batch = Array.from({ length: Math.min(10_000, N_GAMES - done) }, () => {
      const mode = GAME_MODES[Math.floor(rand() * GAME_MODES.length)];
      const moves = Array.from({ length: 5 + Math.floor(rand() * 25) }, () => Math.floor(rand() * 9));
      const createdAt = new Date(now - Math.floor(rand() * 30 * 86_400_000));
      return {
        mode, winner: rand() < 0.5 ? 'X' : 'O', moves, durationSeconds: 10 + Math.floor(rand() * 300), abandoned: rand() < 0.05,
        ...(mode === 'cpu' ? { difficulty: DIFFICULTIES[Math.floor(rand() * DIFFICULTIES.length)], humanWon: rand() < 0.4 } : {}),
        createdAt, updatedAt: createdAt,
      };
    });
    await GameRecord.collection.insertMany(batch);
  }
  await Promise.all([Player.createIndexes(), GameRecord.createIndexes()]);
  return players.map((p) => p.playerId);
}

// ─── server under test ────────────────────────────────────────────────────────

let memProbeId = 0;
function memory(child: ChildProcess, gc: boolean): Promise<NodeJS.MemoryUsage> {
  const id = ++memProbeId;
  return new Promise((resolve) => {
    const onMsg = (msg: { type?: string; id?: number; mem?: NodeJS.MemoryUsage }) => {
      if (msg.type === 'mem' && msg.id === id && msg.mem) { child.off('message', onMsg); resolve(msg.mem); }
    };
    child.on('message', onMsg);
    child.send({ type: 'mem', id, gc });
  });
}

async function waitReady(base: string): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${base}/api/player/leaderboard`);
      if (res.ok && ((await res.json()) as unknown[]).length === 10) return;
    } catch { /* not listening yet */ }
    await sleep(250);
  }
  throw new Error('server did not become ready');
}

async function metricValue(base: string, name: string): Promise<number> {
  const text = await (await fetch(`${base}/metrics`, { headers: { Authorization: `Bearer ${METRICS_TOKEN}` } })).text();
  return text.split('\n').filter((l) => l.startsWith(`${name} `) || l.startsWith(`${name}{`))
    .reduce((sum, l) => sum + Number(l.split(' ').pop()), 0);
}

// ─── SP1: REST ────────────────────────────────────────────────────────────────

let fakeIp = 0;
async function bench(base: string, title: string, method: 'GET' | 'DELETE', nextPath: () => string, expected: number) {
  const latencies: number[] = [];
  const statuses: Record<number, number> = {};
  const result = await new Promise<autocannon.Result>((resolve, reject) => {
    const instance = autocannon({
      url: base, connections: 10, duration: DURATION_S,
      requests: [{
        method,
        // Spread requests over 1,000 client IPs (trust proxy honours the last X-Forwarded-For hop);
        // NODE_ENV=test only raises the limit to 10k/min per IP, so a single IP would hit 429.
        setupRequest: (req) => ({ ...req, path: nextPath(), headers: { ...req.headers, 'x-forwarded-for': `10.0.${(fakeIp >> 8) & 3}.${fakeIp++ % 256}` } }),
      }],
    }, (err, res) => (err ? reject(err) : resolve(res)));
    // @types/autocannon omits the first (client) argument of this event.
    (instance as unknown as EventEmitter).on('response', (_client: unknown, status: number, _bytes: number, ms: number) => {
      latencies.push(ms);
      statuses[status] = (statuses[status] ?? 0) + 1;
    });
  });
  const lat = summarize(latencies);
  const wrong = Object.entries(statuses).filter(([s]) => Number(s) !== expected).reduce((a, [, n]) => a + n, 0);
  const errors = result.errors + result.timeouts + wrong;
  check(`SP1 ${title}`, lat.p95 <= 50 && errors === 0,
    `${lat.n} req (${Math.round(lat.n / DURATION_S)}/s) p50=${lat.p50}ms p95=${lat.p95}ms p99=${lat.p99}ms max=${lat.max}ms errors=${errors} statuses=${JSON.stringify(statuses)}`);
  return { title, ...lat, errors, statuses, rps: Math.round(lat.n / DURATION_S) };
}

// ─── SP2: indexes ─────────────────────────────────────────────────────────────

function winningStages(explain: unknown): string[] {
  const out: string[] = [];
  const walk = (node: unknown, inWinning: boolean): void => {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, inWinning));
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === 'rejectedPlans') continue;
      if (k === 'stage' && inWinning && typeof v === 'string') out.push(v);
      walk(v, inWinning || k === 'winningPlan');
    }
  };
  walk(explain, false);
  return out;
}

async function explains(medianElo: number) {
  type Stats = { executionStats: { nReturned: number; totalKeysExamined: number; totalDocsExamined: number; executionTimeMillis: number } };
  const lb = (await Player.find(PLAYED_RANKED).sort({ elo: -1, rankedWins: -1 }).limit(10)
    .select('-_id name elo rankedWins rankedLosses').explain('executionStats')) as unknown as Stats;
  const rank = await Player.aggregate([{ $match: { elo: { $gt: medianElo }, ...PLAYED_RANKED } }, { $count: 'n' }]).explain('executionStats');
  const byId = await Player.findOne({ playerId: 'perf-player-000123' }).explain('executionStats');
  const del = await mongoose.connection.db!.command({
    explain: { delete: Player.collection.collectionName, deletes: [{ q: { playerId: 'perf-player-000123' }, limit: 1 }] },
    verbosity: 'executionStats',
  });
  const recent = await GameRecord.find().sort({ createdAt: -1 }).limit(10).explain('executionStats');

  const plans = { leaderboard: lb, rank, findOneByPlayerId: byId, deleteOneByPlayerId: del, recentGames: recent };
  const out: Record<string, unknown> = {};
  for (const [name, plan] of Object.entries(plans)) {
    const stages = winningStages(plan);
    check(`SP2 ${name} IXSCAN`, stages.includes('IXSCAN') && !stages.includes('COLLSCAN'), stages.join(' <- '));
    out[name] = stages;
  }
  const { nReturned, totalKeysExamined, totalDocsExamined, executionTimeMillis } = lb.executionStats;
  check('SP2 leaderboard totalDocsExamined <= 100', totalDocsExamined <= 100,
    `nReturned=${nReturned} keys=${totalKeysExamined} docs=${totalDocsExamined} ms=${executionTimeMillis}`);
  return { stages: out, leaderboard: lb.executionStats };
}

// ─── SP3: Socket.io ───────────────────────────────────────────────────────────

function connectClient(base: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(base, { transports: ['websocket'], forceNew: true, reconnection: false });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

/** Plays the winning move when there is one, otherwise a random valid move. */
function chooseMove(state: GameState): number {
  const valid = getValidMoves(state);
  return valid.find((m) => applyMove(state, m).winner === state.currentPlayer) ?? valid[Math.floor(Math.random() * valid.length)];
}

async function socketRound(base: string) {
  const clients = await Promise.all(Array.from({ length: MATCHES * 2 }, () => connectClient(base)));
  const latencies: number[] = [];
  const errors: string[] = [];
  let finished = 0;
  let moves = 0;
  const done = new Set<Socket>();

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`SP3 round timeout (${finished}/${clients.length} finished)`)), 180_000);
    clients.forEach((c, i) => {
      let symbol: 'X' | 'O' | null = null;
      let sentAt: number | null = null;
      c.on('error', (m: string) => errors.push(`error: ${m}`));
      c.on('disconnect', (reason) => { if (!done.has(c)) errors.push(`disconnect: ${reason}`); });
      c.on('opponent_left', () => errors.push('opponent_left'));
      c.on('game_start', (data: { symbol: 'X' | 'O' }) => { symbol = data.symbol; });
      c.on('game_update', (state: GameState) => {
        if (sentAt !== null) { latencies.push(performance.now() - sentAt); sentAt = null; }
        if (state.winner) {
          if (!done.has(c)) { done.add(c); if (++finished === clients.length) { clearTimeout(timer); resolve(); } }
          return;
        }
        if (state.currentPlayer !== symbol) return;
        setTimeout(() => { sentAt = performance.now(); moves++; c.emit('make_move', chooseMove(state)); }, THINK_MS);
      });
      c.emit('join_queue', { name: `Perf ${i}`, symbol: i % 2 ? 'O' : 'X' });
    });
  });

  for (const c of clients) c.disconnect();
  await sleep(1000);
  const [rooms, queued, sockets] = await Promise.all([
    metricValue(base, 'game_rooms_active'),
    metricValue(base, 'matchmaking_queue_size'),
    metricValue(base, 'socket_connections_active'),
  ]);
  return { latencies, errors, moves, games: finished / 2, rooms, queued, sockets };
}

// ─── main ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const serverEntry = path.join(ROOT, 'dist', 'index.js');
  if (!fs.existsSync(serverEntry)) throw new Error('dist/index.js not found: run `npm run build` first');

  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri('perf');
  await mongoose.connect(uri);
  console.log(`Seeding ${N_PLAYERS} players (half ranked) and ${N_GAMES} game records...`);
  const playerIds = await seed();

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = fork(serverEntry, [], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', MONGO_URI: uri, PORT: String(port), METRICS_TOKEN, FRONTEND_URL: 'http://localhost:5173' },
    execArgv: ['--expose-gc', '--require', path.join(__dirname, 'ipc-preload.cjs')],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });

  const report: Record<string, unknown> = {};
  try {
    await waitReady(base);

    // SP4 — idle memory right after boot (before any load).
    await sleep(3000);
    const idle = await memory(child, false);
    const idleGc = await memory(child, true);
    check('SP4 idle RSS <= 300 MB', idle.rss <= 300 * MB,
      `rss=${(idle.rss / MB).toFixed(1)}MB (after GC ${(idleGc.rss / MB).toFixed(1)}MB) heapUsed=${(idleGc.heapUsed / MB).toFixed(1)}MB`);
    report.SP4 = { rssMB: +(idle.rss / MB).toFixed(1), rssAfterGcMB: +(idleGc.rss / MB).toFixed(1), heapUsedAfterGcMB: +(idleGc.heapUsed / MB).toFixed(1) };

    // SP2 — query plans on the seeded data.
    const elos = (await Player.find(PLAYED_RANKED).select('elo').lean()).map((p) => p.elo).sort((a, b) => a - b);
    report.SP2 = await explains(elos[Math.floor(elos.length / 2)]);

    // SP1 — REST, 10 connections, DURATION_S per route.
    const pick = () => playerIds[Math.floor(Math.random() * playerIds.length)];
    const sp1 = [
      await bench(base, 'GET /api/health', 'GET', () => '/api/health', 200),
      await bench(base, 'GET /api/player/leaderboard', 'GET', () => '/api/player/leaderboard', 200),
      await bench(base, 'GET /api/player/:id', 'GET', () => `/api/player/${pick()}`, 200),
    ];
    // Disposable players for DELETE, inserted only now so they never touched the other measurements.
    await Player.collection.insertMany(Array.from({ length: N_DISPOSABLE }, (_, i) => ({
      playerId: `perf-delete-${String(i).padStart(7, '0')}`, name: 'Descartável', elo: 1000, rankedWins: 0, rankedLosses: 0,
    })));
    let del = 0;
    sp1.push(await bench(base, 'DELETE /api/player/:id', 'DELETE', () => `/api/player/perf-delete-${String(del++).padStart(7, '0')}`, 204));
    const left = await Player.countDocuments({ playerId: /^perf-delete-/ });
    console.log(`     DELETE removed ${N_DISPOSABLE - left} existing players (${Math.max(0, del - N_DISPOSABLE)} requests hit ids that no longer existed)`);
    report.SP1 = sp1;

    // SP3 — Socket.io, MATCHES simultaneous games, ROUNDS rounds with fresh clients.
    const rounds = [];
    for (let r = 1; r <= ROUNDS; r++) {
      const round = await socketRound(base);
      const mem = await memory(child, true);
      const lat = summarize(round.latencies);
      console.log(`     round ${r}: ${round.games} games, ${round.moves} moves, p50=${lat.p50}ms p95=${lat.p95}ms p99=${lat.p99}ms errors=${round.errors.length} rooms=${round.rooms} queued=${round.queued} sockets=${round.sockets} heapUsed=${(mem.heapUsed / MB).toFixed(1)}MB rss=${(mem.rss / MB).toFixed(1)}MB`);
      rounds.push({ ...round, lat, heapUsed: mem.heapUsed, rss: mem.rss });
    }
    const all = summarize(rounds.flatMap((r) => r.latencies));
    const errors = rounds.flatMap((r) => r.errors);
    check('SP3 make_move -> game_update p95 <= 50 ms', all.p95 <= 50, `n=${all.n} p50=${all.p50}ms p95=${all.p95}ms p99=${all.p99}ms max=${all.max}ms`);
    check('SP3 errors = 0', errors.length === 0, errors.length ? errors.slice(0, 5).join('; ') : '0');
    check('SP3 rooms, queues and sockets back to 0', rounds.every((r) => r.rooms === 0 && r.queued === 0 && r.sockets === 0),
      rounds.map((r, i) => `r${i + 1}: rooms=${r.rooms} queued=${r.queued} sockets=${r.sockets}`).join(', '));
    const growth = rounds[ROUNDS - 1].heapUsed / rounds[0].heapUsed;
    check('SP3 heapUsed after round 3 <= 110% of round 1', growth <= 1.1,
      `r1=${(rounds[0].heapUsed / MB).toFixed(1)}MB r3=${(rounds[ROUNDS - 1].heapUsed / MB).toFixed(1)}MB (${(growth * 100).toFixed(1)}%)`);
    report.SP3 = {
      latency: all, errors: errors.length,
      rounds: rounds.map((r) => ({ games: r.games, moves: r.moves, ...r.lat, rooms: r.rooms, queued: r.queued, sockets: r.sockets, heapUsedMB: +(r.heapUsed / MB).toFixed(1), rssMB: +(r.rss / MB).toFixed(1) })),
    };
  } finally {
    child.kill();
    await mongoose.disconnect();
    await mongod.stop();
  }

  console.log('\n' + JSON.stringify(report, null, 2));
  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} targets met.`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
