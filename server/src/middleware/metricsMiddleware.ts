import { Request, Response, NextFunction } from 'express';
import { httpRequestDuration, httpRequestsTotal } from '../utils/metrics';
import { countDaily } from '../utils/dailyStats';

export function metricsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const start = Date.now();

  res.on('finish', () => {
    const durationSec = (Date.now() - start) / 1000;
    // Use the matched route pattern (e.g. /api/player/:id) so the label set stays
    // bounded; unmatched paths are bucketed together instead of one label per URL.
    const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched';
    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };
    httpRequestDuration.observe(labels, durationSec);
    httpRequestsTotal.inc(labels);
    if (res.statusCode >= 500) countDaily('http_5xx');
    else if (res.statusCode === 429) countDaily('http_429');
  });

  next();
}
