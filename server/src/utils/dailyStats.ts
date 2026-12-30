import mongoose from 'mongoose';
import { DailyStat } from '../models/DailyStat';
import { dayKey } from './day';

type Queue = 'quickmatch' | 'ranked';
/** bot: a ranked player in placement got the CPU after waiting with no opponent. */
export type SearchOutcome = 'instant' | 'matched' | 'timeout' | 'cancelled' | 'bot';

/** Closed set of counter names, so a DailyStat document never grows past a few dozen fields. */
export type DailyCounter =
  | 'server_starts'
  | 'socket_connections'
  | 'rooms_created'
  | 'rooms_joined'
  | 'room_join_not_found'
  | 'room_join_full'
  | `mm_${Queue}_${SearchOutcome}`
  | `mm_${Queue}_wait_sum`
  | `mm_${Queue}_wait_count`
  | `rematches_${'online' | 'quickmatch' | 'ranked'}`
  | `elo_${'applied' | 'failed' | 'skipped'}`
  | 'placement_completed'
  | 'http_5xx'
  | 'http_429';

interface Bucket {
  c: Map<string, number>;
  peak: number;
}

/** Counts not yet written, by day: flushed every minute instead of one write per event. */
const pending = new Map<string, Bucket>();

function bucket(day: string): Bucket {
  let b = pending.get(day);
  if (!b) pending.set(day, (b = { c: new Map(), peak: 0 }));
  return b;
}

export function countDaily(name: DailyCounter, n = 1, at = new Date()): void {
  const { c } = bucket(dayKey(at));
  c.set(name, (c.get(name) ?? 0) + n);
}

export function noteDailyPeak(connections: number, at = new Date()): void {
  const b = bucket(dayKey(at));
  b.peak = Math.max(b.peak, connections);
}

function putBack(day: string, b: Bucket): void {
  const into = bucket(day);
  for (const [k, v] of b.c) into.c.set(k, (into.c.get(k) ?? 0) + v);
  into.peak = Math.max(into.peak, b.peak);
}

let flushing: Promise<void> = Promise.resolve();

/** Writes the pending counts with $inc. Flushes run one at a time; a failed day is kept for the next one. */
export function flushDailyStats(): Promise<void> {
  flushing = flushing.catch(() => {}).then(async () => {
    if (mongoose.connection.readyState !== 1 || pending.size === 0) return;
    const batch = [...pending];
    pending.clear();
    for (const [day, b] of batch) {
      const inc = Object.fromEntries([...b.c].map(([k, v]) => [`c.${k}`, v]));
      const now = new Date();
      try {
        await DailyStat.collection.updateOne(
          { day },
          {
            ...(b.c.size ? { $inc: inc } : {}),
            $max: { peakConnections: b.peak },
            $set: { updatedAt: now },
            $setOnInsert: { createdAt: now },
          },
          { upsert: true },
        );
      } catch (err) {
        putBack(day, b);
        console.error('DailyStat flush failed:', (err as Error).message);
      }
    }
  });
  return flushing;
}

/** Periodic flush for the running server (index.ts); tests flush by hand. */
export function startDailyStatsFlush(intervalMs = 60_000): () => void {
  const t = setInterval(() => void flushDailyStats(), intervalMs);
  t.unref();
  return () => clearInterval(t);
}
