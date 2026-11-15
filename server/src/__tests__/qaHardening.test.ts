/**
 * QA (Entrega S): coverage the delivery left open.
 * - access log: compressed IPv6 is anonymized (never stored whole);
 * - name sanitization on every socket entry point (create_room, join_room, join_queue);
 * - malformed socket payloads (null) must not take the server down.
 * Seams: HTTP via supertest + getRecentAccesses; Socket.io via socket.io-client.
 */
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import http from 'http';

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
  sockets.splice(0).forEach((s) => s.disconnect());
});

afterAll(async () => {
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await mongoose.disconnect().catch(() => {});
  await mongod.stop();
});

function connect(): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(serverAddress, { transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(s);
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

function once<T>(s: ClientSocket, event: string, ms = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    s.once(event, (v: T) => { clearTimeout(t); resolve(v); });
  });
}

type Start = { symbol: 'X' | 'O'; opponentName: string };

describe('access log: compressed IPv6', () => {
  it.each([
    ['2001:db8::1', '2001:db8:****'],
    ['2001:db8:a:b:c::5', '2001:db8:a:b:****'],
  ])('stores %s only as %s', async (ip, expected) => {
    const { getRecentAccesses } = await import('../middleware/ipMiddleware');
    // trust proxy = 1: the last X-Forwarded-For hop is what req.ip reports.
    await request(serverAddress).get('/api/health').set('X-Forwarded-For', ip);
    const [latest] = getRecentAccesses(1);
    expect(latest.anonymizedIp).toBe(expected);
    expect(JSON.stringify(getRecentAccesses(500))).not.toContain(ip);
  });
});

describe('access log: no playerId (LGPD minimization)', () => {
  it.each(['get', 'delete'] as const)('%s /api/player/:id is logged by route pattern, never the id', async (method) => {
    const { getRecentAccesses } = await import('../middleware/ipMiddleware');
    const id = 'feedface-1234-5678-abcd';
    await request(serverAddress)[method](`/api/player/${id}`);
    const [latest] = getRecentAccesses(1);
    expect(latest.route).toBe('/api/player/:id');
    expect(JSON.stringify(getRecentAccesses(500))).not.toContain(id);
  });

  it('an unmatched path is not stored verbatim', async () => {
    const { getRecentAccesses } = await import('../middleware/ipMiddleware');
    await request(serverAddress).get('/api/nope/feedface-9999');
    expect(getRecentAccesses(1)[0].route).toBe('unmatched');
  });
});

describe('name sanitization on every socket entry point', () => {
  const dirty = `‮Ana​<b>\n\u0000⁦\u{1F600}`;

  it('create_room and join_room names reach the opponent clean', async () => {
    const host = await connect();
    const guest = await connect();
    host.emit('create_room', { name: dirty, symbol: 'X' });
    const code = await once<string>(host, 'room_created');
    const hostStart = once<Start>(host, 'game_start');
    const guestStart = once<Start>(guest, 'game_start');
    guest.emit('join_room', { code, name: `Bia${'z'.repeat(30)}` });
    expect((await guestStart).opponentName).toBe('Anab');
    expect((await hostStart).opponentName).toBe(`Bia${'z'.repeat(17)}`);
  });

  it('only-invisible names fall back per context', async () => {
    const host = await connect();
    const guest = await connect();
    host.emit('create_room', { name: '​⁦', symbol: 'X' });
    const code = await once<string>(host, 'room_created');
    const hostStart = once<Start>(host, 'game_start');
    const guestStart = once<Start>(guest, 'game_start');
    guest.emit('join_room', { code, name: '‮\n' });
    expect((await guestStart).opponentName).toBe('Jogador 1');
    expect((await hostStart).opponentName).toBe('Jogador 2');
  });

  it('join_queue names reach the opponent clean', async () => {
    const a = await connect();
    const b = await connect();
    a.emit('join_queue', { name: dirty });
    await once(a, 'queue_joined');
    const bStart = once<Start>(b, 'game_start');
    b.emit('join_queue', { name: 'Clean' });
    expect((await bStart).opponentName).toBe('Anab');
  });
});

describe('malformed socket payloads', () => {
  // A single `emit(event, null)` must not crash the process (the `= {}` default does not cover null).
  it.each(['create_room', 'join_room', 'join_queue', 'join_ranked_queue'])(
    '%s with a null payload keeps the server up',
    async (event) => {
      const attacker = await connect();
      attacker.emit(event, null);
      await new Promise((r) => setTimeout(r, 200));

      expect((await request(serverAddress).get('/api/health')).status).toBe(200);
      const other = await connect();
      other.emit('create_room', { name: 'Ana' });
      await expect(once<string>(other, 'room_created')).resolves.toMatch(/^[A-Z2-9]{4}$/);
    },
  );
});

describe('non-object socket payloads fall back to defaults (QA final round)', () => {
  const junk: [string, unknown][] = [['a number', 42], ['a string', 'x'], ['a boolean', true], ['an array', []]];

  it.each(junk)('create_room with %s opens a room whose creator is "Jogador 1"', async (_label, payload) => {
    const creator = await connect();
    creator.emit('create_room', payload);
    const code = await once<string>(creator, 'room_created');
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);

    const joiner = await connect();
    const start = once<Start>(joiner, 'game_start');
    joiner.emit('join_room', { code, name: 'Bia' });
    expect((await start).opponentName).toBe('Jogador 1');
  });

  it.each(junk)('join_room with %s answers "Sala não encontrada."', async (_label, payload) => {
    const s = await connect();
    s.emit('join_room', payload);
    expect(await once<string>(s, 'error')).toBe('Sala não encontrada.');
  });

  it.each(junk)('join_ranked_queue with %s is refused for lacking a playerId', async (_label, payload) => {
    const s = await connect();
    s.emit('join_ranked_queue', payload);
    expect(await once<string>(s, 'error')).toBe('Identificador de jogador inválido. Recarregue a página.');
  });

  it.each(junk)('join_queue with %s queues the socket and leave_queue takes it out', async (_label, payload) => {
    const s = await connect();
    s.emit('join_queue', payload);
    expect(await once<{ position: number }>(s, 'queue_joined')).toEqual({ position: 1 });
    s.emit('leave_queue');
    await once(s, 'queue_left');
  });
});

describe('no player names stored or exposed (S2)', () => {
  it('an online room game (create_room/join_room) is recorded without names', async () => {
    const { GameRecord } = await import('../models/GameRecord');
    const host = await connect();
    const guest = await connect();
    host.emit('create_room', { name: 'HostName', symbol: 'X' });
    const code = await once<string>(host, 'room_created');
    const firstUpdate = once(host, 'game_update');
    guest.emit('join_room', { code, name: 'GuestName' });
    await firstUpdate;

    // X: 0,1,2 — O: 3,4
    const seq: [ClientSocket, number][] = [[host, 0], [guest, 3], [host, 1], [guest, 4], [host, 2]];
    let last: { winner: string | null } = { winner: null };
    for (const [s, idx] of seq) {
      const update = once<{ winner: string | null }>(host, 'game_update');
      s.emit('make_move', idx);
      last = await update;
    }
    expect(last.winner).toBe('X');
    await new Promise((r) => setTimeout(r, 200));

    const latest = await GameRecord.collection.findOne({ mode: 'online' }, { sort: { createdAt: -1 } });
    expect(latest).toMatchObject({ mode: 'online', winner: 'X', moves: [0, 3, 1, 4, 2] });
    expect(latest).not.toHaveProperty('players');
    expect(JSON.stringify(latest)).not.toMatch(/HostName|GuestName/);
  });

  it('admin recentGames never returns names, even from a legacy record not yet migrated', async () => {
    const { GameRecord } = await import('../models/GameRecord');
    await GameRecord.collection.insertOne({
      mode: 'online', winner: 'O', moves: [4], durationSeconds: 3, players: ['LegacyAna', 'LegacyBob'],
      createdAt: new Date(Date.now() + 60_000), updatedAt: new Date(),
    });
    const res = await request(serverAddress).get('/api/admin/dashboard').set('x-admin-password', 'test-admin-secret');
    expect(res.status).toBe(200);
    const recent = res.body.mongo.recentGames as Record<string, unknown>[];
    expect(recent[0]).toMatchObject({ mode: 'online', winner: 'O', moveCount: 1 });
    recent.forEach((g) => expect(g).not.toHaveProperty('players'));
    expect(JSON.stringify(res.body)).not.toMatch(/LegacyAna|LegacyBob/);
  });
});
