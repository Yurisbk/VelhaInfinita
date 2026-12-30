import { Router, Request, Response } from 'express';
import { register } from '../utils/metrics';
import { GameRecord, DIFFICULTIES } from '../models/GameRecord';
import { Player, PLAYED_RANKED, PLACED } from '../models/Player';
import { DailyStat } from '../models/DailyStat';
import { getRecentAccesses, getAccessSummary } from '../middleware/ipMiddleware';
import { safeEqual } from '../utils/safeEqual';
import { flushDailyStats } from '../utils/dailyStats';
import { METRICS_TZ, dayKey, lastDays, startOfDay } from '../utils/day';

const router = Router();

/** Periods the panel offers, in São Paulo calendar days ending today. */
export const PERIOD_DAYS = [1, 7, 30, 90];

const ELO_BUCKETS = [0, 900, 950, 1000, 1050, 1100, 1200];
const ELO_LABELS = ['< 900', '900–949', '950–999', '1000–1049', '1050–1099', '1100–1199', '1200+'];
const GAMES_BUCKETS = [1, 2, 5, 10, 25];
const GAMES_LABELS = ['1', '2–4', '5–9', '10–24', '25+'];

/** $bucket output (lower bound or 'rest' as _id) as labeled rows, zero-filled. */
function labelBuckets(rows: { _id: number | string; count: number }[], bounds: number[], labels: string[]) {
  return labels.map((label, i) => ({
    label,
    count: rows.find((r) => (i < bounds.length - 1 ? r._id === bounds[i] : r._id === 'rest'))?.count ?? 0,
  }));
}

/**
 * Middleware: verifica o cabeçalho "x-admin-password" contra ADMIN_PASSWORD do env.
 */
function requireAdmin(req: Request, res: Response, next: () => void): void {
  const provided = req.headers['x-admin-password'];
  const expected = process.env.ADMIN_PASSWORD;

  if (!expected || !safeEqual(provided, expected)) {
    res.status(401).json({ message: 'Senha de admin incorreta.' });
    return;
  }
  next();
}

/**
 * POST /api/admin/verify — valida a senha e retorna ok
 */
router.post('/verify', (req: Request, res: Response): void => {
  const { password } = req.body as { password?: string };
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !safeEqual(password, expected)) {
    res.status(401).json({ ok: false });
    return;
  }
  res.json({ ok: true });
});

type MetricValue = { labels: Record<string, string | number>; value: number; metricName?: string };
type MetricJSON = { name: string; values: MetricValue[] };

/** In-memory Prometheus counters (they reset on every restart), shaped for the panel. */
async function prometheusSnapshot() {
  const metrics = (await register.getMetricsAsJSON()) as unknown as MetricJSON[];
  const values = (name: string) => metrics.find((m) => m.name === name)?.values ?? [];
  const sumMetric = (name: string) => values(name).reduce((acc, v) => acc + v.value, 0);

  function metricByLabel(name: string, labelKey: string): Record<string, number> {
    const result: Record<string, number> = {};
    for (const v of values(name)) {
      const label = String(v.labels[labelKey] ?? 'unknown');
      result[label] = (result[label] ?? 0) + v.value;
    }
    return result;
  }

  /** Histogram average per label value, from its _sum and _count series */
  function histogramAvg(name: string, labelKey: string): Record<string, { avg: number; count: number }> {
    const sums: Record<string, number> = {};
    const counts: Record<string, number> = {};
    for (const v of values(name)) {
      const label = String(v.labels[labelKey] ?? 'unknown');
      if (v.metricName === `${name}_sum`) sums[label] = (sums[label] ?? 0) + v.value;
      if (v.metricName === `${name}_count`) counts[label] = (counts[label] ?? 0) + v.value;
    }
    const result: Record<string, { avg: number; count: number }> = {};
    for (const [label, count] of Object.entries(counts)) {
      if (count > 0) result[label] = { avg: Math.round(((sums[label] ?? 0) / count) * 10) / 10, count };
    }
    return result;
  }

  /** Average and p95 latency per route. p95 is the upper bound of its histogram bucket (null: above the last one). */
  function latencyByRoute(): Record<string, { count: number; avgMs: number; p95Ms: number | null }> {
    const name = 'http_request_duration_seconds';
    const perRoute = new Map<string, { sum: number; count: number; le: Map<number, number> }>();
    for (const v of values(name)) {
      const route = String(v.labels.route);
      let r = perRoute.get(route);
      if (!r) perRoute.set(route, (r = { sum: 0, count: 0, le: new Map() }));
      if (v.metricName === `${name}_sum`) r.sum += v.value;
      else if (v.metricName === `${name}_count`) r.count += v.value;
      else if (v.metricName === `${name}_bucket`) {
        const le = v.labels.le === '+Inf' ? Infinity : Number(v.labels.le);
        r.le.set(le, (r.le.get(le) ?? 0) + v.value);
      }
    }
    const result: Record<string, { count: number; avgMs: number; p95Ms: number | null }> = {};
    for (const [route, r] of perRoute) {
      if (!r.count) continue;
      // Bucket counts are cumulative, and stay so when summed across methods and status codes.
      const p95 = [...r.le].sort((a, b) => a[0] - b[0]).find(([, n]) => n >= 0.95 * r.count)?.[0] ?? Infinity;
      result[route] = {
        count: r.count,
        avgMs: Math.round((r.sum / r.count) * 1000),
        p95Ms: Number.isFinite(p95) ? Math.round(p95 * 1000) : null,
      };
    }
    return result;
  }

  const cpuByDifficulty: Record<string, { human: number; cpu: number }> = {};
  for (const v of values('cpu_games_total')) {
    const d = String(v.labels.difficulty);
    cpuByDifficulty[d] ??= { human: 0, cpu: 0 };
    cpuByDifficulty[d][v.labels.result === 'human' ? 'human' : 'cpu'] += v.value;
  }

  const matchmakingSearches: Record<string, Record<string, number>> = {};
  for (const v of values('matchmaking_searches_total')) {
    const q = String(v.labels.queue);
    matchmakingSearches[q] ??= {};
    matchmakingSearches[q][String(v.labels.outcome)] = v.value;
  }

  const httpErrors = values('http_requests_total')
    .filter((v) => Number(v.labels.status_code) >= 500)
    .reduce((acc, v) => acc + v.value, 0);

  return {
    uptimeSeconds: Math.round(process.uptime()),
    activeConnections: sumMetric('socket_connections_active'),
    peakConnections: sumMetric('socket_connections_peak'),
    connectionsOpened: sumMetric('socket_connections_total'),
    activeRooms: sumMetric('game_rooms_active'),
    queueSizes: metricByLabel('matchmaking_queue_size', 'queue'),
    gamesStarted: metricByLabel('games_started_total', 'mode'),
    gamesWon: metricByLabel('games_won_total', 'mode'),
    gamesAbandoned: metricByLabel('games_abandoned_total', 'mode'),
    rematches: metricByLabel('rematches_total', 'mode'),
    avgDuration: histogramAvg('game_duration_seconds', 'mode'),
    avgMoves: histogramAvg('game_moves', 'mode'),
    matchmakingWait: histogramAvg('matchmaking_wait_seconds', 'queue'),
    matchmakingSearches,
    onlineRooms: metricByLabel('online_rooms_total', 'event'),
    cpuByDifficulty,
    eloUpdates: metricByLabel('elo_updates_total', 'status'),
    httpRequests: metricByLabel('http_requests_total', 'route'),
    httpLatency: latencyByRoute(),
    totalHttpRequests: sumMetric('http_requests_total'),
    httpErrors,
  };
}

/** Persisted stats for the last `days` days (MongoDB): games, ranking and the daily counters. */
async function mongoSnapshot(days: number) {
  const since = startOfDay(days - 1);
  const since24h = new Date(Date.now() - 24 * 3600 * 1000);
  const dayList = lastDays(days);
  const notAbandoned = { $ne: ['$abandoned', true] };
  // Placement games against the CPU are ranked, but shown apart so they never pass for games between people.
  const modeKey = { $cond: ['$vsBot', 'ranked_bot', '$mode'] };

  type ModeRow = { _id: string; count: number; abandoned: number; avgDuration: number | null; avgMoves: number | null };
  type GamesFacet = {
    byMode: ModeRow[];
    perDay: { _id: { day: string; mode: string }; count: number }[];
    perHour: { _id: number; count: number }[];
    winners: { _id: 'X' | 'O'; count: number }[];
    cpu: { _id: { difficulty: string; symbol: 'X' | 'O' }; total: number; humanWins: number }[];
  };
  type PlayersFacet = {
    elo: { _id: number | string; count: number }[];
    games: { _id: number | string; count: number }[];
    active: { n: number }[];
    fresh: { n: number }[];
  };

  // Counts still waiting for the periodic flush would otherwise be missing from today.
  await flushDailyStats();

  const [totalGames, gamesLast24h, [games], [players], recentGames, rankedPlayers, playedRanked, eloAgg, leaderboard, daily] =
    await Promise.all([
      GameRecord.estimatedDocumentCount(),
      GameRecord.countDocuments({ createdAt: { $gte: since24h } }),
      GameRecord.aggregate<GamesFacet>([
        { $match: { createdAt: { $gte: since } } },
        {
          $facet: {
            byMode: [
              {
                $group: {
                  _id: modeKey,
                  count: { $sum: 1 },
                  abandoned: { $sum: { $cond: ['$abandoned', 1, 0] } },
                  // Abandoned games stop early: averaging them in would hide how long a real game takes.
                  avgDuration: { $avg: { $cond: [notAbandoned, '$durationSeconds', null] } },
                  avgMoves: { $avg: { $cond: [notAbandoned, { $size: { $ifNull: ['$moves', []] } }, null] } },
                },
              },
              { $sort: { count: -1 } },
            ],
            perDay: [
              {
                $group: {
                  _id: {
                    day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: METRICS_TZ } },
                    mode: modeKey,
                  },
                  count: { $sum: 1 },
                },
              },
            ],
            perHour: [{ $group: { _id: { $hour: { date: '$createdAt', timezone: METRICS_TZ } }, count: { $sum: 1 } } }],
            // Who wins between two people: abandonments say nothing about the first-move advantage, and the CPU skews it.
            winners: [
              { $match: { abandoned: { $ne: true }, mode: { $ne: 'cpu' }, vsBot: { $ne: true }, winner: { $in: ['X', 'O'] } } },
              { $group: { _id: '$winner', count: { $sum: 1 } } },
            ],
            cpu: [
              { $match: { mode: 'cpu', difficulty: { $exists: true }, humanWon: { $exists: true } } },
              {
                $group: {
                  _id: {
                    difficulty: '$difficulty',
                    // Not stored: the human played the winner's symbol if they won, the other one if they lost.
                    symbol: { $cond: ['$humanWon', '$winner', { $cond: [{ $eq: ['$winner', 'X'] }, 'O', 'X'] }] },
                  },
                  total: { $sum: 1 },
                  humanWins: { $sum: { $cond: ['$humanWon', 1, 0] } },
                },
              },
            ],
          },
        },
      ]),
      Player.aggregate<PlayersFacet>([
        { $match: PLAYED_RANKED },
        {
          $facet: {
            elo: [{ $bucket: { groupBy: '$elo', boundaries: ELO_BUCKETS, default: 'rest', output: { count: { $sum: 1 } } } }],
            games: [
              {
                $bucket: {
                  groupBy: { $add: ['$rankedWins', '$rankedLosses'] },
                  boundaries: GAMES_BUCKETS,
                  default: 'rest',
                  output: { count: { $sum: 1 } },
                },
              },
            ],
            // updatedAt moves on every ranked result, so it marks who played ranked in the period.
            active: [{ $match: { updatedAt: { $gte: since } } }, { $count: 'n' }],
            fresh: [{ $match: { createdAt: { $gte: since } } }, { $count: 'n' }],
          },
        },
      ]),
      GameRecord.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .select('-_id mode winner durationSeconds moves abandoned difficulty vsBot createdAt')
        .lean(),
      Player.countDocuments(PLACED),
      Player.countDocuments(PLAYED_RANKED),
      Player.aggregate<{ avg: number }>([{ $match: PLACED }, { $group: { _id: null, avg: { $avg: '$elo' } } }]),
      Player.find(PLACED).sort({ elo: -1, rankedWins: -1 }).limit(10).select('-_id name elo rankedWins rankedLosses').lean(),
      DailyStat.find({ day: { $gte: dayList[0] } }).sort({ day: 1 }).select('-_id day c peakConnections').lean(),
    ]);

  const perDay = dayList.map((day) => {
    const byMode: Record<string, number> = {};
    for (const r of games.perDay) if (r._id.day === day) byMode[r._id.mode] = r.count;
    return { day, total: Object.values(byMode).reduce((a, b) => a + b, 0), byMode };
  });

  const cpu = DIFFICULTIES.map((difficulty) => {
    const rows = games.cpu.filter((r) => r._id.difficulty === difficulty);
    const side = (symbol: 'X' | 'O') => {
      const r = rows.find((x) => x._id.symbol === symbol);
      return { total: r?.total ?? 0, humanWins: r?.humanWins ?? 0 };
    };
    const asX = side('X');
    const asO = side('O');
    return { difficulty, total: asX.total + asO.total, humanWins: asX.humanWins + asO.humanWins, asX, asO };
  }).filter((r) => r.total > 0);

  const dailyTotals: Record<string, number> = {};
  for (const d of daily) for (const [k, v] of Object.entries(d.c ?? {})) dailyTotals[k] = (dailyTotals[k] ?? 0) + v;

  return {
    totalGames,
    gamesLast24h,
    rankedPlayers,
    /** played ranked but not all placement games yet */
    inPlacement: playedRanked - rankedPlayers,
    avgElo: eloAgg[0] ? Math.round(eloAgg[0].avg) : null,
    leaderboard,
    recentGames: recentGames.map((g) => ({ ...g, moves: undefined, moveCount: g.moves?.length ?? 0 })),
    period: {
      days,
      since: since.toISOString(),
      firstDay: dayKey(since),
      timezone: METRICS_TZ,
      games: games.byMode.reduce((a, b) => a + b.count, 0),
      byMode: games.byMode.map((b) => ({
        mode: b._id,
        count: b.count,
        abandoned: b.abandoned,
        avgDuration: b.avgDuration === null ? null : Math.round(b.avgDuration),
        avgMoves: b.avgMoves === null ? null : Math.round(b.avgMoves * 10) / 10,
      })),
      perDay,
      perHour: Array.from({ length: 24 }, (_, h) => games.perHour.find((r) => r._id === h)?.count ?? 0),
      winners: { X: games.winners.find((w) => w._id === 'X')?.count ?? 0, O: games.winners.find((w) => w._id === 'O')?.count ?? 0 },
      cpu,
      ranked: {
        active: players?.active[0]?.n ?? 0,
        newPlayers: players?.fresh[0]?.n ?? 0,
        eloDistribution: labelBuckets(players?.elo ?? [], ELO_BUCKETS, ELO_LABELS),
        gamesPerPlayer: labelBuckets(players?.games ?? [], GAMES_BUCKETS, GAMES_LABELS),
      },
      daily: {
        totals: dailyTotals,
        peakConnections: daily.reduce((a, d) => Math.max(a, d.peakConnections ?? 0), 0),
        perDay: dayList.map((day) => {
          const d = daily.find((x) => x.day === day);
          return { day, c: d?.c ?? {}, peakConnections: d?.peakConnections ?? 0 };
        }),
      },
    },
  };
}

/**
 * GET /api/admin/dashboard?days=7 — métricas consolidadas (requer admin). `days`: 1, 7, 30 ou 90 (padrão 7).
 */
router.get('/dashboard', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const days = req.query.days === undefined ? 7 : Number(req.query.days);
  if (!PERIOD_DAYS.includes(days)) {
    res.status(400).json({ message: 'Período inválido.' });
    return;
  }
  try {
    const prometheus = await prometheusSnapshot();
    let mongo: Awaited<ReturnType<typeof mongoSnapshot>> | null = null;
    try {
      mongo = await mongoSnapshot(days);
    } catch {
      // MongoDB offline — retorna só as métricas em memória
    }
    res.json({ prometheus, mongo, recentAccesses: getRecentAccesses(100), accessSummary: getAccessSummary() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao coletar métricas.' });
  }
});

export default router;
