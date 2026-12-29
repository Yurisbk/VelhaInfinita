import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { GameRecord } from '../models/GameRecord';
import { Player } from '../models/Player';
import { migrateRemoveNames } from '../scripts/migrate-remove-names';

let mongod: MongoMemoryServer;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

it('removes names from game records and sanitizes player names, idempotently', async () => {
  // Raw inserts: the current schema no longer has `players`, so seed like the old data.
  await GameRecord.collection.insertMany([
    { mode: 'online', winner: 'X', moves: [0, 3, 1, 4, 2], durationSeconds: 10, players: ['Ana', 'Bob'], createdAt: new Date() },
    { mode: 'ranked', winner: 'O', moves: [], durationSeconds: 5, players: ['Caio', 'Dani'], createdAt: new Date() },
    { mode: 'cpu', winner: 'O', moves: [], durationSeconds: 5, createdAt: new Date() },
  ]);
  await Player.collection.insertMany([
    { playerId: 'clean-0001', name: 'José', elo: 1000, rankedWins: 1, rankedLosses: 0 },
    { playerId: 'dirty-0001', name: '\u202EEvil\u200BName', elo: 1000, rankedWins: 1, rankedLosses: 0 },
    { playerId: 'dirty-0002', name: '\u200B\u2066', elo: 1000, rankedWins: 0, rankedLosses: 1 },
  ]);

  const first = await migrateRemoveNames();
  expect(first).toEqual({ gameRecordsWithNames: 2, playersToSanitize: 2, gameRecordsUpdated: 2, playersUpdated: 2 });

  const second = await migrateRemoveNames();
  expect(second).toEqual({ gameRecordsWithNames: 0, playersToSanitize: 0, gameRecordsUpdated: 0, playersUpdated: 0 });

  expect(await GameRecord.collection.countDocuments({ players: { $exists: true } })).toBe(0);
  expect(await GameRecord.collection.countDocuments()).toBe(3);
  const names = (await Player.find().sort({ playerId: 1 }).lean()).map((p) => p.name);
  expect(names).toEqual(['José', 'EvilName', 'Jogador']);
});
