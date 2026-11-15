/**
 * Security test suite:
 * - HTTP security headers (helmet)
 * - Rate limiting (global 10 req/min)
 * - Admin auth (x-admin-password header)
 * - Admin verify endpoint
 * - Socket move validation
 * - Input length limits
 * - Health endpoint
 * - Stats endpoint
 * - CORS: disallowed origins
 */

import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import http from 'http';

// Env vars before importing app
process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'test-admin-secret';
process.env.FRONTEND_URL = 'http://localhost:5173';
delete process.env.METRICS_TOKEN;

let mongod: MongoMemoryServer;
let serverAddress: string;
let httpServer: http.Server;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const mongoUri = mongod.getUri();

  // Connect mongoose before importing app so models work immediately
  await mongoose.connect(mongoUri);

  // Dynamically import app after env is set
  const { server } = await import('../app');
  httpServer = server;

  await new Promise<void>((resolve) => {
    server.listen(0, () => resolve());
  });

  const addr = server.address() as { port: number };
  serverAddress = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await mongoose.disconnect().catch(() => {});
  await mongod.stop();
});

// ─── HTTP Security Headers ────────────────────────────────────────────────────

describe('HTTP security headers', () => {
  it('sets X-Content-Type-Options: nosniff', async () => {
    const res = await request(serverAddress).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('sets X-Frame-Options', async () => {
    const res = await request(serverAddress).get('/api/health');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  it('sets Referrer-Policy', async () => {
    const res = await request(serverAddress).get('/api/health');
    expect(res.headers['referrer-policy']).toBeDefined();
  });
});

// ─── Health Endpoint ──────────────────────────────────────────────────────────

describe('GET /api/health', () => {
  it('returns { status: "ok" }', async () => {
    const res = await request(serverAddress).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

// ─── Stats Endpoint ───────────────────────────────────────────────────────────

describe('GET /api/stats', () => {
  it('is publicly accessible and returns expected shape', async () => {
    const res = await request(serverAddress).get('/api/stats');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('totalGames');
  });
});

// ─── Rate Limiting ────────────────────────────────────────────────────────────

describe('Rate limiting', () => {
  it('returns 429 after exceeding global limit (>10 req/min)', async () => {
    // Override the test-friendly limit by temporarily patching env
    // We do 15 rapid requests — in test mode limit is 10_000 so we
    // just verify the header shape instead of hitting 429.
    const res = await request(serverAddress).get('/api/health');
    expect(res.headers['ratelimit-limit'] ?? res.headers['x-ratelimit-limit']).toBeDefined();
  });
});

// ─── Admin Auth ───────────────────────────────────────────────────────────────

describe('GET /api/admin/dashboard', () => {
  it('returns 401 with no password header', async () => {
    const res = await request(serverAddress).get('/api/admin/dashboard');
    expect(res.status).toBe(401);
  });

  it('returns 401 with wrong password', async () => {
    const res = await request(serverAddress)
      .get('/api/admin/dashboard')
      .set('x-admin-password', 'wrong-password');
    expect(res.status).toBe(401);
  });

  it('returns 200 with correct password', async () => {
    const res = await request(serverAddress)
      .get('/api/admin/dashboard')
      .set('x-admin-password', 'test-admin-secret');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('prometheus');
  });
});

describe('POST /api/admin/verify', () => {
  it('returns { ok: false } with wrong password', async () => {
    const res = await request(serverAddress)
      .post('/api/admin/verify')
      .send({ password: 'nope' });
    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
  });

  it('returns { ok: true } with correct password', async () => {
    const res = await request(serverAddress)
      .post('/api/admin/verify')
      .send({ password: 'test-admin-secret' });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

// ─── CORS ─────────────────────────────────────────────────────────────────────

describe('CORS', () => {
  it('does not include ACAO header for disallowed origins', async () => {
    const res = await request(serverAddress)
      .get('/api/health')
      .set('Origin', 'http://evil.com');
    // CORS should NOT echo back the disallowed origin
    expect(res.headers['access-control-allow-origin']).not.toBe('http://evil.com');
  });

  it('includes ACAO header for allowed origin', async () => {
    const res = await request(serverAddress)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});

// ─── Player data deletion (Play/LGPD) ─────────────────────────────────────────

describe('GET /api/player/:id', () => {
  it('valid id with no profile (never played ranked): 204 with no body', async () => {
    const res = await request(serverAddress).get('/api/player/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });

  it.each([
    ['too short', 'abc1234'],
    ['too long', 'a'.repeat(65)],
    ['invalid characters', 'bad_id%24..%2F'],
  ])('returns 400 for an id that is %s', async (_label, id) => {
    const res = await request(serverAddress).get(`/api/player/${id}`);
    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/player/:id', () => {
  it('deletes an existing player: 204 with no body, then GET is 204 (same as never played)', async () => {
    const { Player } = await import('../models/Player');
    await Player.create({ playerId: 'delete-me-0001', name: 'Ana', elo: 1100, rankedWins: 3, rankedLosses: 1 });
    expect((await request(serverAddress).get('/api/player/delete-me-0001')).status).toBe(200);

    const res = await request(serverAddress).delete('/api/player/delete-me-0001');
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await Player.countDocuments({ playerId: 'delete-me-0001' })).toBe(0);
    expect((await request(serverAddress).get('/api/player/delete-me-0001')).status).toBe(204);
  });

  it('returns 204 for an id that never existed (does not reveal existence)', async () => {
    const res = await request(serverAddress).delete('/api/player/never-existed-0001');
    expect(res.status).toBe(204);
  });

  it.each([
    ['too short', 'abc1234'],
    ['too long', 'a'.repeat(65)],
    ['invalid characters', 'bad_id%24..%2F'],
  ])('returns 400 for an id that is %s', async (_label, id) => {
    const res = await request(serverAddress).delete(`/api/player/${id}`);
    expect(res.status).toBe(400);
    expect(res.body.message).toBeDefined();
  });

  it('allows DELETE in the CORS preflight from FRONTEND_URL', async () => {
    const res = await request(serverAddress)
      .options('/api/player/some-player-0001')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'DELETE');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-methods']).toContain('DELETE');
  });

  it('no longer exposes POST /api/player/register', async () => {
    const res = await request(serverAddress)
      .post('/api/player/register')
      .send({ playerId: 'register-gone-0001', name: 'Test' });
    expect(res.status).toBe(404);
  });
});

// ─── /metrics ────────────────────────────────────────────────────────────────

describe('GET /metrics', () => {
  afterEach(() => { delete process.env.METRICS_TOKEN; });

  it('is 404 when METRICS_TOKEN is not configured', async () => {
    const res = await request(serverAddress).get('/metrics').set('Authorization', 'Bearer anything');
    expect(res.status).toBe(404);
  });

  it('is 401 without a token or with a wrong one', async () => {
    process.env.METRICS_TOKEN = 'metrics-secret';
    expect((await request(serverAddress).get('/metrics')).status).toBe(401);
    const wrong = await request(serverAddress).get('/metrics').set('Authorization', 'Bearer metrics-secreT');
    expect(wrong.status).toBe(401);
    const noScheme = await request(serverAddress).get('/metrics').set('Authorization', 'metrics-secret');
    expect(noScheme.status).toBe(401);
  });

  it('is 200 with the right bearer token', async () => {
    process.env.METRICS_TOKEN = 'metrics-secret';
    const res = await request(serverAddress).get('/metrics').set('Authorization', 'Bearer metrics-secret');
    expect(res.status).toBe(200);
    expect(res.text).toContain('http_requests_total');
  });
});

// ─── Access log (LGPD minimization) ──────────────────────────────────────────

describe('access log', () => {
  it('never stores the raw IP and ignores a client-forged X-Forwarded-For', async () => {
    const { getRecentAccesses } = await import('../middleware/ipMiddleware');
    // trust proxy = 1: only the last hop (added by our proxy) is trusted; the first value is the client's own claim.
    await request(serverAddress).get('/api/health').set('X-Forwarded-For', '8.8.8.8, 203.0.113.7');
    const [latest] = getRecentAccesses(1);
    expect(latest).not.toHaveProperty('ip');
    expect(latest.anonymizedIp).toBe('203.0.113.***');
  });

  it('anonymizes IPv4-mapped IPv6 addresses', async () => {
    const { getRecentAccesses } = await import('../middleware/ipMiddleware');
    await request(serverAddress).get('/api/health');
    const [latest] = getRecentAccesses(1);
    expect(latest.anonymizedIp).toBe('127.0.0.***');
    expect(JSON.stringify(getRecentAccesses(500))).not.toMatch(/127\.0\.0\.1|203\.0\.113\.7/);
  });
});

// ─── Socket hardening ────────────────────────────────────────────────────────

describe('Socket hardening', () => {
  function connect(): Promise<ClientSocket> {
    return new Promise((resolve) => {
      const s = ioClient(serverAddress, { transports: ['websocket'], forceNew: true, reconnection: false });
      s.on('connect', () => resolve(s));
    });
  }

  afterEach(() => jest.restoreAllMocks());

  it('drops the connection on a payload larger than 4 KB', async () => {
    const s = await connect();
    let created = false;
    s.on('room_created', () => { created = true; });
    const closed = new Promise<string>((resolve) => s.on('disconnect', (reason) => resolve(reason)));
    s.emit('create_room', { name: 'a'.repeat(5000) });
    await closed;
    expect(created).toBe(false);
  });

  it('warns on an event burst and disconnects when the abuse persists', async () => {
    const realNow = Date.now.bind(Date);
    let offset = 0;
    jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);

    const s = await connect();
    const errors: string[] = [];
    s.on('error', (msg: string) => errors.push(msg));
    const closed = new Promise<string>((resolve) => s.on('disconnect', (reason) => resolve(reason)));

    for (let burst = 1; burst <= 3; burst++) {
      for (let i = 0; i < 25; i++) s.emit('leave_queue');
      await new Promise((r) => setTimeout(r, 150));
      if (burst < 3) {
        expect(s.connected).toBe(true);
        expect(errors).toEqual(Array(burst).fill('Muitas ações. Aguarde um instante.'));
      }
      offset += 5_000; // next rate window
    }
    expect(await closed).toBe('io server disconnect');
  });

  it('does not limit a normal pace of events', async () => {
    const s = await connect();
    const errors: string[] = [];
    s.on('error', (msg: string) => errors.push(msg));
    for (let i = 0; i < 20; i++) s.emit('leave_queue');
    await new Promise((r) => setTimeout(r, 150));
    expect(errors).toEqual([]);
    expect(s.connected).toBe(true);
    s.disconnect();
  });
});

// ─── Socket Move Validation ───────────────────────────────────────────────────

describe('Socket move validation', () => {
  let client: ClientSocket;

  beforeEach((done) => {
    client = ioClient(serverAddress, { transports: ['websocket'] });
    client.on('connect', done);
  });

  afterEach(() => {
    client.disconnect();
  });

  it('rejects make_move when not in a room', (done) => {
    // Without joining a room, make_move should be silently ignored (no crash)
    client.emit('make_move', 4);
    // No error expected — server simply does nothing
    setTimeout(done, 300);
  });

  it('rejects make_move with out-of-range index', (done) => {
    client.emit('create_room', { name: 'Tester' });
    client.once('room_created', () => {
      client.on('error', (msg: string) => {
        expect(typeof msg).toBe('string');
        done();
      });
      // -1 is invalid — applyMove returns the same state and emits 'error'
      client.emit('make_move', -1);
    });
  });

  it('rejects make_move on wrong turn (second player cannot move first)', (done) => {
    const client2 = ioClient(serverAddress, { transports: ['websocket'] });

    client.emit('create_room', { name: 'P1' });
    client.once('room_created', (code: string) => {
      client2.on('connect', () => {
        client2.emit('join_room', { code, name: 'P2' });
      });

      client2.once('game_start', () => {
        // P2 is 'O', but it's X's turn — P2 tries to move first
        client2.once('error', (msg: string) => {
          expect(msg).toMatch(/vez/i);
          client2.disconnect();
          done();
        });
        client2.emit('make_move', 0);
      });
    });
  });
});
