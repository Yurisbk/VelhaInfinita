import mongoose, { Schema } from 'mongoose';

/**
 * Anonymous per-day counters (São Paulo day) that must survive restarts: the Render free plan sleeps and
 * restarts often, which wipes the in-memory Prometheus counters. No identifier, IP or location goes here.
 */
export interface IDailyStat {
  day: string;
  /** counter name → value, see DailyCounter */
  c: Record<string, number>;
  /** most simultaneous socket connections seen that day */
  peakConnections: number;
}

const dailyStatSchema = new Schema<IDailyStat>(
  {
    day: { type: String, required: true, unique: true },
    c: { type: Schema.Types.Mixed, default: {} },
    peakConnections: { type: Number, default: 0 },
  },
  { timestamps: true, minimize: false },
);

export const DailyStat = mongoose.model<IDailyStat>('DailyStat', dailyStatSchema);
