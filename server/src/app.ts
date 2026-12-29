import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import http from 'http';

import statsRouter from './routes/stats';
import adminRouter from './routes/admin';
import playerRouter from './routes/player';
import { registerGameSocket } from './sockets/gameSocket';
import { metricsMiddleware } from './middleware/metricsMiddleware';
import { ipMiddleware } from './middleware/ipMiddleware';
import { register, activeSocketConnections, socketConnectionsTotal, socketConnectionsPeak } from './utils/metrics';
import { countDaily, noteDailyPeak } from './utils/dailyStats';
import { safeEqual } from './utils/safeEqual';

export const app = express();
export const server = http.createServer(app);

// ─── Socket.io ────────────────────────────────────────────────────────────────
export const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 4096, // game events are tiny; bigger frames are dropped with the connection
  pingInterval: 10000,
  pingTimeout: 20000,
});

let connections = 0;
let peakConnections = 0;
io.on('connection', (socket) => {
  connections++;
  peakConnections = Math.max(peakConnections, connections);
  activeSocketConnections.set(connections);
  socketConnectionsTotal.inc();
  socketConnectionsPeak.set(peakConnections);
  countDaily('socket_connections');
  noteDailyPeak(connections);
  socket.on('disconnect', () => activeSocketConnections.set(--connections));
});
registerGameSocket(io);

// ─── Rate Limiters ────────────────────────────────────────────────────────────

const IS_TEST = process.env.NODE_ENV === 'test';

// Behind Render/Vercel the client IP comes in X-Forwarded-For; without this every
// visitor would share the proxy's IP (and a single rate-limit bucket).
app.set('trust proxy', 1);

/** Global: 120 requests per minute per IP */
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: IS_TEST ? 10_000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Muitas requisições. Tente novamente em 1 minuto.' },
});

/** Admin: 20 req/min (auto-refresh every 15 s) — also slows down password guessing */
const adminLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: IS_TEST ? 10_000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Limite do painel admin atingido.' },
});

// ─── Express Middleware ───────────────────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);
app.use(
  cors({
    origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
    credentials: true,
  }),
);
app.use(express.json({ limit: '16kb' }));
app.use(metricsMiddleware);
app.use(ipMiddleware);

// Apply global limiter to all routes
app.use(globalLimiter);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/stats', statsRouter);
app.use('/api/admin', adminLimiter, adminRouter);
app.use('/api/player', playerRouter);

/** Prometheus scrape: off (404) unless METRICS_TOKEN is set, then Bearer token required. */
app.get('/metrics', async (req, res) => {
  const token = process.env.METRICS_TOKEN;
  if (!token) {
    res.status(404).json({ message: 'Não encontrado.' });
    return;
  }
  if (!safeEqual(req.headers.authorization, `Bearer ${token}`)) {
    res.set('WWW-Authenticate', 'Bearer').status(401).json({ message: 'Não autorizado.' });
    return;
  }
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
