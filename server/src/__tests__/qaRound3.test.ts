/**
 * QA, rodada 3 (2026-11-15): contrato novo de GET /api/player/:id (204 para id válido sem perfil)
 * e remoção de invisíveis em qualquer posição do apelido, testados pelas portas públicas
 * (HTTP, socket e sanitizeName).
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

const get = (id: string) => request(serverAddress).get(`/api/player/${id}`);

describe('GET /api/player/:id: contrato da rodada 3', () => {
  it.each([
    ['UUID v4 da web (crypto.randomUUID)', '3f2b8c1e-9a4d-4e7f-b6a1-0c2d3e4f5a6b'],
    ['UUID em maiúsculas', '3F2B8C1E-9A4D-4E7F-B6A1-0C2D3E4F5A6B'],
    ['8 caracteres (mínimo)', 'abcd1234'],
    ['64 caracteres (máximo)', 'a'.repeat(64)],
  ])('id válido sem perfil (%s) responde 204 sem corpo nem JSON', async (_label, id) => {
    const res = await get(id);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(res.headers['content-type']).toBeUndefined();
  });

  it.each([
    ['7 caracteres', 'abcd123'],
    ['espaço codificado', 'abcd%201234'],
    ['travessia codificada', '%2E%2E%2Fadmin%2Fstats'],
    ['sublinhado', 'abcd_1234'],
    ['letra acentuada', 'abcdé1234'],
  ])('id inválido (%s) continua 400 com mensagem', async (_label, id) => {
    const res = await get(id);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'ID inválido.' });
  });

  it('perfil existente continua 200 com os campos públicos e a posição, sem _id', async () => {
    const { Player } = await import('../models/Player');
    await Player.create({ playerId: 'qa3-top-player-01', name: 'Topo', elo: 1300, rankedWins: 5, rankedLosses: 0 });
    await Player.create({ playerId: 'qa3-second-plr-02', name: 'Segundo', elo: 1200, rankedWins: 3, rankedLosses: 2 });

    const res = await get('qa3-second-plr-02');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ playerId: 'qa3-second-plr-02', name: 'Segundo', elo: 1200, rankedWins: 3, rankedLosses: 2, rank: 2 });
  });

  it('/leaderboard continua sendo o ranking, não um id', async () => {
    const res = await request(serverAddress).get('/api/player/leaderboard');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('o mesmo id passa de 200 para 204 depois do DELETE, igual a quem nunca jogou', async () => {
    const { Player } = await import('../models/Player');
    await Player.create({ playerId: 'qa3-delete-flow-03', name: 'Some', elo: 1010, rankedWins: 1, rankedLosses: 0 });
    expect((await get('qa3-delete-flow-03')).status).toBe(200);
    expect((await request(serverAddress).delete('/api/player/qa3-delete-flow-03')).status).toBe(204);

    const after = await get('qa3-delete-flow-03');
    const never = await get('qa3-never-played-04');
    expect([after.status, after.text]).toEqual([204, '']);
    expect([never.status, never.text]).toEqual([204, '']);
  });
});

describe('apelido com invisíveis numa ranqueada de verdade (socket → banco → ranking)', () => {
  it('quem entra como "Ana" + invisíveis aparece como "Ana" para o oponente, no perfil e no ranking', async () => {
    // Already placed, so both show up in the ranking after the game (the name is refreshed by the result).
    const { Player } = await import('../models/Player');
    await Player.create([
      { playerId: 'qa3-fake-ana-0001', name: 'Old', elo: 1000, rankedWins: 3, rankedLosses: 2 },
      { playerId: 'qa3-beto-real-002', name: 'Old', elo: 1000, rankedWins: 2, rankedLosses: 3 },
    ]);
    const a = await connect();
    const b = await connect();
    const starts = [once<{ symbol: 'X' | 'O'; opponentName?: string }>(a, 'game_start'), once<{ symbol: 'X' | 'O'; opponentName?: string }>(b, 'game_start')];
    a.emit('join_ranked_queue', { name: 'Anaㅤ️‍', symbol: 'X', playerId: 'qa3-fake-ana-0001' });
    await once(a, 'queue_joined');
    b.emit('join_ranked_queue', { name: 'ㅤ'.repeat(20) + 'Beᅟto\u{E0041}', symbol: 'O', playerId: 'qa3-beto-real-002' });
    const [sa, sb] = await Promise.all(starts);
    expect(sa.opponentName).toBe('Beto');
    expect(sb.opponentName).toBe('Ana');

    const x = sa.symbol === 'X' ? a : b;
    const o = x === a ? b : a;
    const elo = [once(a, 'elo_update'), once(b, 'elo_update')];
    for (const [s, idx] of [[x, 0], [o, 3], [x, 1], [o, 4], [x, 2]] as [ClientSocket, number][]) {
      const update = once(x, 'game_update');
      s.emit('make_move', idx);
      await update;
    }
    await Promise.all(elo);

    expect((await get('qa3-fake-ana-0001')).body.name).toBe('Ana');
    expect((await get('qa3-beto-real-002')).body.name).toBe('Beto');
    const board: { name: string }[] = (await request(serverAddress).get('/api/player/leaderboard')).body;
    expect(board.map((p) => p.name)).toEqual(expect.arrayContaining(['Ana', 'Beto']));
    expect(board.every((p) => !/\p{Default_Ignorable_Code_Point}/u.test(p.name))).toBe(true);
  });
});

describe('sanitizeName: todo Default_Ignorable_Code_Point some em qualquer posição', () => {
  // Fonte independente: a propriedade Unicode do motor de regex, varrida em todo o espaço de code points.
  const ignorables: number[] = [];
  for (let cp = 0; cp <= 0x10ffff; cp++) {
    if (cp >= 0xd800 && cp <= 0xdfff) continue;
    if (/\p{Default_Ignorable_Code_Point}/u.test(String.fromCodePoint(cp))) ignorables.push(cp);
  }

  it('a varredura encontra a lista completa (sanidade da fonte)', () => {
    expect(ignorables.length).toBeGreaterThan(4000);
    expect(ignorables).toEqual(expect.arrayContaining([0x3164, 0x115f, 0x1160, 0xffa0, 0x034f, 0xfe0f, 0xe0041, 0x200b, 0x202e]));
  });

  it('no início, no meio e no fim de "Ana", cada um deles some e sobra exatamente "Ana"', () => {
    const kept: string[] = [];
    for (const cp of ignorables) {
      const ch = String.fromCodePoint(cp);
      for (const input of [ch + 'Ana', 'A' + ch + 'na', 'Ana' + ch, ch + ch + 'A' + ch + 'n' + ch + 'a' + ch + ch]) {
        if (sanitizeName(input, 'Jogador') !== 'Ana') kept.push(`U+${cp.toString(16).toUpperCase()}`);
      }
    }
    expect(kept).toEqual([]);
  });

  it('o preenchedor Khitan U+16FE4 (Mn, fora da lista) também some', () => {
    expect(sanitizeName('A\u{16FE4}na\u{16FE4}', 'Jogador')).toBe('Ana');
    expect(sanitizeName('\u{16FE4}', 'Jogador')).toBe('Jogador');
  });

  it.each([
    ['fillers e espaços alternados', 'ㅤ ᅟ ᅠ ﾠ ', 'Jogador'],
    ['filler entre palavras com espaços repetidos', 'Ana  ㅤ  ﾠ  Maria', 'Ana Maria'],
    ['marca visível continua (contrato \\p{M})', 'Joséㅤ', 'José'],
    ['devanágari com filler no fim', 'नमस्तेㅤ', 'नमस्ते'],
  ])('%s', (_label, input, expected) => {
    expect(sanitizeName(input, 'Jogador')).toBe(expected);
  });

  // Rodada 3 (QA): um caractere não permitido entre a letra e o acento não pode deixar o nome decomposto.
  it.each([
    ['NUL', 'Jose\u0000́'],
    ['emoji', 'Jose\u{1F600}́'],
    ['NBSP', 'Jose ́'],
  ])('com %s entre a letra e o acento, o nome sai em NFC ("José" com U+00E9)', (_label, input) => {
    expect(sanitizeName(input, 'Jogador')).toBe('José');
  });
});
