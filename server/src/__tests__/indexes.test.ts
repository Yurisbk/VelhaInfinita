/**
 * S4/SP2: the ranking queries use indexes (IXSCAN, never COLLSCAN) and return
 * exactly what the old $expr filter returned.
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { Player, PLAYED_RANKED, PLACED, PLACEMENT_GAMES } from '../models/Player';
import { GameRecord } from '../models/GameRecord';

const OLD_RANKED = { $expr: { $gt: [{ $add: ['$rankedWins', '$rankedLosses'] }, 0] } };
const N = 2000;

let mongod: MongoMemoryServer;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  // Unique elos keep the sort deterministic. ELO only moves in ranked games, so unranked players sit at 1000.
  const docs = Array.from({ length: N }, (_, i) => {
    const ranked = i % 2 === 0;
    return {
      playerId: `player-${String(i).padStart(6, '0')}`,
      name: `P${i}`,
      elo: ranked ? 1 + ((i * 7919) % N) : 1000,
      rankedWins: ranked && i % 4 === 0 ? (i % 13) + 1 : 0,
      rankedLosses: ranked && i % 4 !== 0 ? (i % 11) + 1 : 0,
    };
  });
  await Player.insertMany(docs);
  await Promise.all([Player.createIndexes(), GameRecord.createIndexes()]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

type Plan = { stage?: string; [k: string]: unknown };

/** Every stage name inside the winning plan(s) of an explain output. */
function winningStages(explain: unknown): string[] {
  const out: string[] = [];
  const walk = (node: unknown, inWinning: boolean): void => {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, inWinning));
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node as Plan)) {
      if (k === 'rejectedPlans') continue;
      if (k === 'stage' && inWinning && typeof v === 'string') out.push(v);
      walk(v, inWinning || k === 'winningPlan');
    }
  };
  walk(explain, false);
  return out;
}

function expectIndexOnly(explain: unknown): void {
  const stages = winningStages(explain);
  expect(stages).toContain('IXSCAN');
  expect(stages).not.toContain('COLLSCAN');
}

const leaderboard = (filter: object) =>
  Player.find(filter).sort({ elo: -1, rankedWins: -1 }).limit(10).select('-_id name elo rankedWins rankedLosses');

describe('ranking queries', () => {
  it('leaderboard returns the same top 10 as the old $expr filter', async () => {
    const [now, before] = await Promise.all([leaderboard(PLAYED_RANKED).lean(), leaderboard(OLD_RANKED).lean()]);
    expect(now).toHaveLength(10);
    expect(now).toEqual(before);
    expect(now.every((p) => p.rankedWins + p.rankedLosses > 0)).toBe(true);
  });

  it('rank is the same as with the old $expr filter', async () => {
    for (const elo of [1, 500, 999, 1500, 1999]) {
      const [now, before, unfiltered] = await Promise.all([
        Player.countDocuments({ elo: { $gt: elo }, ...PLAYED_RANKED }),
        Player.countDocuments({ elo: { $gt: elo }, ...OLD_RANKED }),
        Player.countDocuments({ elo: { $gt: elo } }),
      ]);
      expect(now).toBe(before);
      if (elo < 1000) expect(now).toBe(unfiltered - N / 2); // the 1000 unranked players are left out
    }
  });

  it('leaderboard uses the elo index and examines at most 100 documents', async () => {
    const explain = (await leaderboard(PLAYED_RANKED).explain('executionStats')) as unknown as {
      executionStats: { totalDocsExamined: number };
    };
    expectIndexOnly(explain);
    expect(explain.executionStats.totalDocsExamined).toBeLessThanOrEqual(100);
    console.log('leaderboard explain', JSON.stringify({ stages: winningStages(explain), ...explain.executionStats }, ['stages', 'nReturned', 'totalKeysExamined', 'totalDocsExamined', 'executionTimeMillis']));
  });

  it('rank count uses the elo index', async () => {
    const explain = await Player.aggregate([
      { $match: { elo: { $gt: 1000 }, ...PLAYED_RANKED } },
      { $count: 'n' },
    ]).explain('executionStats');
    expectIndexOnly(explain);
    console.log('rank explain', JSON.stringify(winningStages(explain)));
  });

  it('placed-only leaderboard and position still walk the elo index', async () => {
    const top = await leaderboard(PLACED).lean();
    expect(top.length).toBeGreaterThan(0);
    expect(top.every((p) => p.rankedWins + p.rankedLosses >= PLACEMENT_GAMES)).toBe(true);
    const board = (await leaderboard(PLACED).explain('executionStats')) as unknown as { executionStats: { totalDocsExamined: number } };
    expectIndexOnly(board);
    expect(board.executionStats.totalDocsExamined).toBeLessThanOrEqual(200);
    const rank = await Player.aggregate([{ $match: { elo: { $gt: 1000 }, ...PLACED } }, { $count: 'n' }]).explain('executionStats');
    expectIndexOnly(rank);
    console.log('placed explain', JSON.stringify({ leaderboard: winningStages(board), docs: board.executionStats.totalDocsExamined, rank: winningStages(rank) }));
  });

  it('findOne and deleteOne by playerId use the playerId index', async () => {
    const find = await Player.findOne({ playerId: 'player-000010' }).explain('executionStats');
    expectIndexOnly(find);

    const del = await mongoose.connection.db!.command({
      explain: { delete: Player.collection.collectionName, deletes: [{ q: { playerId: 'player-000010' }, limit: 1 }] },
      verbosity: 'executionStats',
    });
    expectIndexOnly(del);
    console.log('playerId explain', JSON.stringify({ findOne: winningStages(find), deleteOne: winningStages(del) }));
  });

  it('recent games use the createdAt index', async () => {
    const explain = await GameRecord.find().sort({ createdAt: -1 }).limit(10).explain('executionStats');
    expectIndexOnly(explain);
  });
});
