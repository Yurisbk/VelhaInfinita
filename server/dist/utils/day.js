"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.METRICS_TZ = void 0;
exports.dayKey = dayKey;
exports.startOfDay = startOfDay;
exports.lastDays = lastDays;
/** Metric days follow Brazil's clock (where the players are), not the server's UTC. */
exports.METRICS_TZ = 'America/Sao_Paulo';
const DAY_MS = 86400000;
const parts = new Intl.DateTimeFormat('en-US', { timeZone: exports.METRICS_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
/** 'YYYY-MM-DD' of `date` in METRICS_TZ. */
function dayKey(date = new Date()) {
    const p = Object.fromEntries(parts.formatToParts(date).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
}
/** 00:00 in METRICS_TZ of the day `daysAgo` days before `now`. */
function startOfDay(daysAgo, now = new Date()) {
    // shortcut: Brazil has had no DST since 2019, so São Paulo is always UTC-3.
    return new Date(`${dayKey(new Date(now.getTime() - daysAgo * DAY_MS))}T00:00:00-03:00`);
}
/** The last `days` day keys, oldest first, ending today. */
function lastDays(days, now = new Date()) {
    return Array.from({ length: days }, (_, i) => dayKey(new Date(now.getTime() - (days - 1 - i) * DAY_MS)));
}
//# sourceMappingURL=day.js.map