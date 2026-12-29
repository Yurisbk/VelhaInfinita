import { Request, Response, NextFunction } from 'express';
import geoip from 'geoip-lite';

/** Only the anonymized IP is kept (LGPD minimization); the raw one never leaves the request. */
export interface AccessEntry {
  anonymizedIp: string;
  country: string | null;
  city: string | null;
  region: string | null;
  timestamp: string;
  route: string;
  method: string;
}

const MAX_ENTRIES = 500;
const accessLog: AccessEntry[] = [];

// req.ip honours `trust proxy` (set in app.ts), so a client-forged X-Forwarded-For is ignored.
function extractIp(req: Request): string {
  return (req.ip ?? req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
}

function anonymizeIp(ip: string): string {
  if (ip.includes(':')) {
    // IPv6 — keep at most the first 4 groups, never past a '::' (it would keep the whole address)
    return ip.split('::')[0].split(':').slice(0, 4).join(':') + ':****';
  }
  // IPv4 — zero last octet
  const parts = ip.split('.');
  if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.***`;
  return ip;
}

/** The admin panel polls every 15 s and a scraper hits /metrics: logging them would push visitors out of the log. */
const NOT_LOGGED = /^\/(api\/admin|metrics)(\/|$)/;

export function ipMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (NOT_LOGGED.test(req.path)) { next(); return; }
  const rawIp = extractIp(req);
  const geo = geoip.lookup(rawIp);
  const timestamp = new Date().toISOString();

  // Logged on finish so the matched route pattern is known: /api/player/:id, never the playerId itself.
  res.on('finish', () => {
    const entry: AccessEntry = {
      anonymizedIp: anonymizeIp(rawIp),
      country: geo?.country ?? null,
      city: geo?.city ?? null,
      region: geo?.region ?? null,
      timestamp,
      route: req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched',
      method: req.method,
    };

    if (accessLog.length >= MAX_ENTRIES) {
      accessLog.shift();
    }
    accessLog.push(entry);
  });

  next();
}

export function getRecentAccesses(limit = 100): AccessEntry[] {
  return accessLog.slice(-limit).reverse();
}

/** Totals over the same in-memory log (no extra data kept): accesses by country and the busiest places. */
export function getAccessSummary(): {
  total: number;
  oldest: string | null;
  byCountry: Record<string, number>;
  topPlaces: { place: string; count: number }[];
} {
  const byCountry: Record<string, number> = {};
  const places = new Map<string, number>();
  for (const e of accessLog) {
    const country = e.country ?? '??';
    byCountry[country] = (byCountry[country] ?? 0) + 1;
    if (e.city) {
      const place = [e.city, e.region, e.country].filter(Boolean).join(', ');
      places.set(place, (places.get(place) ?? 0) + 1);
    }
  }
  const topPlaces = [...places]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([place, count]) => ({ place, count }));
  return { total: accessLog.length, oldest: accessLog[0]?.timestamp ?? null, byCountry, topPlaces };
}
