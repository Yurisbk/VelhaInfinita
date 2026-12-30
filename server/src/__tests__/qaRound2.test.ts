/**
 * QA, rodada 2 (plano 2026-11-15-base-legal.md, C5 e sanitização): casos de exclusão
 * que os testes do dev não cobrem e a lista pública de caracteres invisíveis.
 */

import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import http from 'http';
import { sanitizeName } from '../utils/sanitizeName';

process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'test-admin-secret';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.METRICS_TOKEN = 'test-metrics-token';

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
  const addr = server.address() as { port: number };
  serverAddress = `http://127.0.0.1:${addr.port}`;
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

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

interface Started { symbol: 'X' | 'O'; opponentName?: string }
interface State { winner: 'X' | 'O' | null }
type Pair = { x: ClientSocket; o: ClientSocket; xId: string; oId: string };

/** Ranked match between ids[0] (prefers X) and ids[1] (prefers O); returns them as X/O. */
async function rankedPair(ids: [string, string]): Promise<Pair> {
  const a = await connect();
  const b = await connect();
  const starts = [once<Started>(a, 'game_start'), once<Started>(b, 'game_start'), once(a, 'game_update'), once(b, 'game_update')];
  a.emit('join_ranked_queue', { name: 'Ana', symbol: 'X', playerId: ids[0] });
  await once(a, 'queue_joined');
  b.emit('join_ranked_queue', { name: 'Beto', symbol: 'O', playerId: ids[1] });
  const [sa] = (await Promise.all(starts)) as [Started];
  return sa.symbol === 'X' ? { x: a, o: b, xId: ids[0], oId: ids[1] } : { x: b, o: a, xId: ids[1], oId: ids[0] };
}

/** X plays the top row, O plays 3 and 4: X wins on the 5th move. */
async function playXWins(x: ClientSocket, o: ClientSocket): Promise<void> {
  const seq: [ClientSocket, number][] = [[x, 0], [o, 3], [x, 1], [o, 4], [x, 2]];
  for (const [s, idx] of seq) {
    const update = once<State>(x, 'game_update');
    s.emit('make_move', idx);
    await update;
  }
}

async function playerStatus(id: string): Promise<number> {
  return (await request(serverAddress).get(`/api/player/${id}`)).status;
}

describe('C5: exclusão durante ranqueada (casos extras do QA)', () => {
  it('excluído na janela de revanche não é recriado pela revanche, e o oponente fica com o ELO da 1ª partida', async () => {
    const { x, o, xId, oId } = await rankedPair(['qa-rematch-gone-01', 'qa-rematch-kept-02']);
    const firstElo = [once(x, 'elo_update'), once(o, 'elo_update')];
    await playXWins(x, o);
    await Promise.all(firstElo);
    expect(await playerStatus(xId)).toBe(200);
    const { Player } = await import('../models/Player');
    const keptBefore = await Player.findOne({ playerId: oId }).lean();

    expect((await request(serverAddress).delete(`/api/player/${xId}`)).status).toBe(204);
    expect(await playerStatus(xId)).toBe(204);

    let lateElo = 0;
    x.on('elo_update', () => lateElo++);
    o.on('elo_update', () => lateElo++);
    const restart = [once<Started>(x, 'game_start'), once<Started>(o, 'game_start'), once(x, 'game_update')];
    x.emit('request_rematch');
    await once(o, 'rematch_requested');
    o.emit('request_rematch');
    const [sx] = (await Promise.all(restart)) as [Started];
    // Symbols swap on rematch: the old O is now X.
    const [nx, no] = sx.symbol === 'X' ? [x, o] : [o, x];
    await playXWins(nx, no);
    await wait(300);

    expect(await playerStatus(xId)).toBe(204);
    expect(await Player.findOne({ playerId: xId }).lean()).toBeNull();
    expect(await Player.findOne({ playerId: oId }).lean()).toMatchObject({
      elo: keptBefore!.elo, rankedWins: keptBefore!.rankedWins, rankedLosses: keptBefore!.rankedLosses,
    });
    expect(lateElo).toBe(0);
  });

  it('mesmo playerId em duas salas (duas abas): a exclusão vale para as duas', async () => {
    const gone = 'qa-twotabs-gone-01';
    const p1 = await rankedPair([gone, 'qa-twotabs-opp1-02']);
    const p2 = await rankedPair([gone, 'qa-twotabs-opp2-03']);

    expect((await request(serverAddress).delete(`/api/player/${gone}`)).status).toBe(204);
    await playXWins(p1.x, p1.o);
    await playXWins(p2.x, p2.o);
    await wait(300);

    const { Player } = await import('../models/Player');
    expect(await Player.findOne({ playerId: gone }).lean()).toBeNull();
    expect(await Player.findOne({ playerId: 'qa-twotabs-opp1-02' }).lean()).toBeNull();
    expect(await Player.findOne({ playerId: 'qa-twotabs-opp2-03' }).lean()).toBeNull();
    expect(await playerStatus(gone)).toBe(204);
  });

  it('excluído que PERDE a partida também não é recriado', async () => {
    const { x, o, oId, xId } = await rankedPair(['qa-winner-kept-01', 'qa-loser-gone-02']);
    expect(oId).toBe('qa-loser-gone-02');
    expect((await request(serverAddress).delete(`/api/player/${oId}`)).status).toBe(204);
    await playXWins(x, o);
    await wait(300);
    const { Player } = await import('../models/Player');
    expect(await Player.findOne({ playerId: oId }).lean()).toBeNull();
    expect(await Player.findOne({ playerId: xId }).lean()).toBeNull();
    expect(await playerStatus(oId)).toBe(204);
  });

  it('excluir outro id não afeta uma ranqueada em andamento: ELO aplicado normalmente (K 64 da classificação)', async () => {
    const { x, o, xId, oId } = await rankedPair(['qa-bystander-x-01', 'qa-bystander-o-02']);
    expect((await request(serverAddress).delete('/api/player/qa-someone-else-99')).status).toBe(204);
    const elo = [once<{ newElo: number }>(x, 'elo_update'), once<{ newElo: number }>(o, 'elo_update')];
    await playXWins(x, o);
    expect((await Promise.all(elo)).map((e) => e.newElo)).toEqual([1032, 968]);
    const { Player } = await import('../models/Player');
    expect(await Player.findOne({ playerId: xId }).lean()).toMatchObject({ elo: 1032, rankedWins: 1 });
    expect(await Player.findOne({ playerId: oId }).lean()).toMatchObject({ elo: 968, rankedLosses: 1 });
  });

  it('excluir um id não tira da fila quem está na partida rápida nem na ranqueada com outro id', async () => {
    const quick = await connect();
    const ranked = await connect();
    quick.emit('join_queue', { name: 'Rápido' });
    await once(quick, 'queue_joined');
    ranked.emit('join_ranked_queue', { name: 'Fila', playerId: 'qa-stays-queued-01' });
    await once(ranked, 'queue_joined');
    let left = 0;
    quick.on('queue_left', () => left++);
    ranked.on('queue_left', () => left++);

    expect((await request(serverAddress).delete('/api/player/qa-other-id-0002')).status).toBe(204);
    await wait(150);
    expect(left).toBe(0);

    // Still queued: a new ranked player is matched with the one waiting.
    const joiner = await connect();
    const started = once<Started>(joiner, 'game_start');
    joiner.emit('join_ranked_queue', { name: 'Novo', playerId: 'qa-joiner-id-0003' });
    expect((await started).opponentName).toBe('Fila');
  });

  it('DELETE com id inválido responde 400 e não mexe na partida', async () => {
    const { x, o } = await rankedPair(['qa-invalid-x-0001', 'qa-invalid-o-0002']);
    expect((await request(serverAddress).delete('/api/player/a%20b')).status).toBe(400);
    expect((await request(serverAddress).delete(`/api/player/${'a'.repeat(65)}`)).status).toBe(400);
    const elo = once(x, 'elo_update');
    await playXWins(x, o);
    await expect(elo).resolves.toBeDefined();
  });
});

describe('sanitizeName: lista pública de caracteres invisíveis', () => {
  // invisible-characters.com, menos os já cobertos por sanitizeName.test.ts.
  const invisibles = [
    0x00a0, 0x00ad, 0x034f, 0x061c, 0x115f, 0x1160, 0x17b4, 0x17b5, 0x180e, 0x2000, 0x2007, 0x200a, 0x200c, 0x200d,
    0x200e, 0x200f, 0x202f, 0x205f, 0x2060, 0x2061, 0x2062, 0x2063, 0x2064, 0x206a, 0x206f, 0x2800, 0x3000, 0x3164,
    0xfeff, 0xffa0, 0x1d159, 0x1d173, 0x1d17a, 0xe0001, 0xe0020, 0xe007f, 0x16fe4, 0x180b, 0xe0100,
  ];

  it.each(invisibles.map((cp) => [cp.toString(16).toUpperCase(), cp]))('U+%s sozinho (e repetido) vira o nome padrão', (_hex, cp) => {
    const ch = String.fromCodePoint(cp as number);
    expect(sanitizeName(ch, 'Jogador')).toBe('Jogador');
    expect(sanitizeName(ch.repeat(5) + ' ' + ch, 'Jogador')).toBe('Jogador');
  });

  // Rodada 3: invisíveis saem antes do corte, então a letra fica.
  it('invisíveis nos 20 primeiros caracteres saem antes do corte: sobra a letra', () => {
    expect(sanitizeName('ㅤ'.repeat(20) + 'A', 'Jogador')).toBe('A');
  });

  it.each([
    ['tailandês com marca', 'ก็'],
    ['letra com duas marcas', 'à́'],
    ['hebraico com niqqud', 'שָׁלוֹם'],
    ['jamo conjunto visível', '각'],
  ])('mantém nomes visíveis com marcas (\\p{M}): %s', (_label, input) => {
    expect(sanitizeName(input, 'Jogador')).toBe(input.normalize('NFC'));
  });
});
