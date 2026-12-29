"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.countDaily = countDaily;
exports.noteDailyPeak = noteDailyPeak;
exports.flushDailyStats = flushDailyStats;
exports.startDailyStatsFlush = startDailyStatsFlush;
const mongoose_1 = __importDefault(require("mongoose"));
const DailyStat_1 = require("../models/DailyStat");
const day_1 = require("./day");
/** Counts not yet written, by day: flushed every minute instead of one write per event. */
const pending = new Map();
function bucket(day) {
    let b = pending.get(day);
    if (!b)
        pending.set(day, (b = { c: new Map(), peak: 0 }));
    return b;
}
function countDaily(name, n = 1, at = new Date()) {
    const { c } = bucket((0, day_1.dayKey)(at));
    c.set(name, (c.get(name) ?? 0) + n);
}
function noteDailyPeak(connections, at = new Date()) {
    const b = bucket((0, day_1.dayKey)(at));
    b.peak = Math.max(b.peak, connections);
}
function putBack(day, b) {
    const into = bucket(day);
    for (const [k, v] of b.c)
        into.c.set(k, (into.c.get(k) ?? 0) + v);
    into.peak = Math.max(into.peak, b.peak);
}
let flushing = Promise.resolve();
/** Writes the pending counts with $inc. Flushes run one at a time; a failed day is kept for the next one. */
function flushDailyStats() {
    flushing = flushing.catch(() => { }).then(async () => {
        if (mongoose_1.default.connection.readyState !== 1 || pending.size === 0)
            return;
        const batch = [...pending];
        pending.clear();
        for (const [day, b] of batch) {
            const inc = Object.fromEntries([...b.c].map(([k, v]) => [`c.${k}`, v]));
            const now = new Date();
            try {
                await DailyStat_1.DailyStat.collection.updateOne({ day }, {
                    ...(b.c.size ? { $inc: inc } : {}),
                    $max: { peakConnections: b.peak },
                    $set: { updatedAt: now },
                    $setOnInsert: { createdAt: now },
                }, { upsert: true });
            }
            catch (err) {
                putBack(day, b);
                console.error('DailyStat flush failed:', err.message);
            }
        }
    });
    return flushing;
}
/** Periodic flush for the running server (index.ts); tests flush by hand. */
function startDailyStatsFlush(intervalMs = 60000) {
    const t = setInterval(() => void flushDailyStats(), intervalMs);
    t.unref();
    return () => clearInterval(t);
}
//# sourceMappingURL=dailyStats.js.map