import { useState, useEffect, useCallback, FormEvent, ReactNode } from 'react';
import { m as motion } from 'framer-motion'; // alias: this file already uses `m` for local variables

type Avg = Record<string, { avg: number; count: number }>;

interface PrometheusData {
  uptimeSeconds: number;
  activeConnections: number;
  peakConnections?: number;
  activeRooms: number;
  queueSizes: Record<string, number>;
  gamesStarted: Record<string, number>;
  gamesWon: Record<string, number>;
  gamesAbandoned: Record<string, number>;
  rematches: Record<string, number>;
  avgDuration: Avg;
  avgMoves: Avg;
  eloUpdates: Record<string, number>;
  httpRequests: Record<string, number>;
  httpLatency?: Record<string, { count: number; avgMs: number; p95Ms: number | null }>;
  totalHttpRequests: number;
  httpErrors: number;
}

interface RecentGame {
  mode: string;
  winner: string;
  durationSeconds: number;
  moveCount: number;
  abandoned?: boolean;
  difficulty?: string;
  createdAt: string;
}

interface LeaderRow {
  name: string;
  elo: number;
  rankedWins: number;
  rankedLosses: number;
}

interface CpuRow {
  difficulty: string;
  total: number;
  humanWins: number;
  asX: { total: number; humanWins: number };
  asO: { total: number; humanWins: number };
}

interface Bucket {
  label: string;
  count: number;
}

interface PeriodData {
  days: number;
  games: number;
  byMode: { mode: string; count: number; abandoned: number; avgDuration: number | null; avgMoves: number | null }[];
  perDay: { day: string; total: number; byMode: Record<string, number> }[];
  perHour: number[];
  winners: { X: number; O: number };
  cpu: CpuRow[];
  ranked: { active: number; newPlayers: number; eloDistribution: Bucket[]; gamesPerPlayer: Bucket[] };
  daily: {
    totals: Record<string, number>;
    peakConnections: number;
    perDay: { day: string; c: Record<string, number>; peakConnections: number }[];
  };
}

interface MongoData {
  totalGames: number;
  gamesLast24h: number;
  recentGames: RecentGame[];
  rankedPlayers: number;
  /** Played ranked but not all placement games yet (missing on older servers) */
  inPlacement?: number;
  avgElo: number | null;
  leaderboard: LeaderRow[];
  /** Missing while the server still runs the version without periods. */
  period?: PeriodData;
}

interface AccessEntry {
  anonymizedIp: string;
  country: string | null;
  city: string | null;
  region: string | null;
  timestamp: string;
  route: string;
  method: string;
}

interface AccessSummary {
  total: number;
  oldest: string | null;
  byCountry: Record<string, number>;
  topPlaces: { place: string; count: number }[];
}

interface DashboardData {
  prometheus: PrometheusData;
  mongo: MongoData | null;
  recentAccesses: AccessEntry[];
  accessSummary?: AccessSummary;
}

const SESSION_KEY = 'ttt_admin_pw';
const REFRESH_MS = 15_000;
const PERIODS = [
  { days: 1, label: 'Hoje' },
  { days: 7, label: '7 dias' },
  { days: 30, label: '30 dias' },
  { days: 90, label: '90 dias' },
];

const MODE_LABEL: Record<string, string> = {
  local: 'Local',
  cpu: 'vs CPU',
  online: 'Online amigo',
  quickmatch: 'Partida rápida',
  ranked: 'Ranqueado',
  ranked_bot: 'Classificação vs CPU',
};
const DIFF_LABEL: Record<string, string> = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil', insane: 'Insano' };
const QUEUE_LABEL: Record<string, string> = { quickmatch: 'Partida rápida', ranked: 'Ranqueado' };

const modeLabel = (m: string) => MODE_LABEL[m] ?? m;
const sum = (r: Record<string, number> = {}) => Object.values(r).reduce((a, b) => a + b, 0);
const pct = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)}%` : '—');

let regionNames: Intl.DisplayNames | null = null;
try { regionNames = new Intl.DisplayNames(['pt-BR'], { type: 'region' }); } catch { /* old browser: show the code */ }
function countryName(code: string): string {
  if (code === '??') return 'Desconhecido';
  try { return regionNames?.of(code) ?? code; } catch { return code; }
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m < 60) return s ? `${m}min ${s}s` : `${m}min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}min`;
}

/** 'YYYY-MM-DD' (São Paulo day from the server) as 'seg., 28/12'. */
function formatDay(day: string, withWeekday = true): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', {
    ...(withWeekday ? { weekday: 'short' } : {}),
    day: '2-digit',
    month: '2-digit',
  });
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-sm font-bold text-fg/60 uppercase tracking-widest">{title}</h2>
        {hint && <p className="text-fg/60 text-xs">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="card flex flex-col gap-1 min-w-0">
      <p className="text-fg/60 text-xs uppercase tracking-wider truncate">{label}</p>
      <p className="text-3xl font-black tabular-nums truncate">{value}</p>
      {sub && <p className="text-fg/60 text-xs">{sub}</p>}
    </div>
  );
}

function CardTitle({ children }: { children: ReactNode }) {
  return <p className="text-fg/70 text-sm font-semibold mb-3">{children}</p>;
}

/**
 * Horizontal bars for one measure (magnitude) — a single hue for every bar;
 * the label and value stay in text colors. Hover shows the exact value.
 */
function BarChart({
  data,
  format = (v) => String(v),
  labelFor = (k) => k,
  barClass = 'bg-indigo-500',
  labelWidth = 'w-28',
  limit,
  showZero = false,
  sort = true,
}: {
  data: Record<string, number>;
  format?: (v: number) => string;
  labelFor?: (key: string) => string;
  barClass?: string | ((key: string) => string);
  labelWidth?: string;
  limit?: number;
  /** Keep 0-valued rows (e.g. a 0% win rate is meaningful) */
  showZero?: boolean;
  /** false keeps the given order (buckets, days) instead of largest first */
  sort?: boolean;
}) {
  let entries = Object.entries(data).filter(([, v]) => showZero || v > 0);
  if (sort) entries = entries.sort((a, b) => b[1] - a[1]);
  entries = entries.slice(0, limit);
  const max = Math.max(...entries.map(([, v]) => v), 1);
  if (entries.length === 0 || entries.every(([, v]) => v === 0)) return <p className="text-fg/60 text-sm">Nenhum dado ainda</p>;
  return (
    <div className="space-y-2">
      {entries.map(([key, value]) => (
        <div key={key} className="group flex items-center gap-3" title={`${labelFor(key)}: ${format(value)}`}>
          <span className={`text-fg/60 text-xs ${labelWidth} shrink-0 truncate`}>{labelFor(key)}</span>
          <div className="flex-1 h-4 rounded bg-fg/5 overflow-hidden">
            <motion.div
              className={`h-full rounded-r group-hover:brightness-125 ${typeof barClass === 'function' ? barClass(key) : barClass}`}
              initial={{ width: 0 }}
              animate={{ width: `${(value / max) * 100}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          </div>
          <span className="text-fg font-semibold text-sm w-14 text-right tabular-nums shrink-0">{format(value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Vertical bars in a fixed order (days, hours). Every `tickEvery`-th label is shown; hover shows the exact value. */
function ColumnChart({
  items,
  tickEvery = 1,
  barClass = 'bg-indigo-500',
}: {
  items: { key: string; label: string; value: number; title: string }[];
  tickEvery?: number;
  barClass?: string;
}) {
  const max = Math.max(...items.map((i) => i.value), 1);
  if (items.every((i) => i.value === 0)) return <p className="text-fg/60 text-sm">Nenhum dado ainda</p>;
  return (
    <div>
      <p className="text-fg/60 text-xs text-right tabular-nums mb-1">máx. {max}</p>
      <div className="flex items-end gap-px h-32" role="list">
        {items.map((it) => (
          <div key={it.key} role="listitem" className="group flex-1 h-full flex items-end" title={it.title} aria-label={it.title}>
            <motion.div
              className={`w-full rounded-t group-hover:brightness-125 ${barClass}`}
              initial={{ height: 0 }}
              animate={{ height: `${(it.value / max) * 100}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-px mt-1 border-t border-fg/10 pt-1" aria-hidden="true">
        {items.map((it, i) => (
          <span key={it.key} className="flex-1 min-w-0 text-[10px] leading-tight text-fg/60 text-center overflow-visible whitespace-nowrap">
            {i % tickEvery === 0 ? it.label : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

function Table({
  head,
  rows,
  empty = 'Nenhum dado ainda',
  leftCols = 1,
}: {
  head: string[];
  rows: ReactNode[][];
  empty?: string;
  /** How many leading columns are text (left-aligned); the rest are numbers */
  leftCols?: number;
}) {
  if (rows.length === 0) return <p className="text-fg/60 text-sm">{empty}</p>;
  return (
    <div className="overflow-x-auto -mx-2">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-fg/60 text-xs border-b border-fg/10">
            {head.map((h, i) => (
              <th key={h} className={`pb-2 px-2 font-medium whitespace-nowrap ${i < leftCols ? 'text-left' : 'text-right'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-fg/5">
          {rows.map((cells, r) => (
            <tr key={r}>
              {cells.map((c, i) => (
                <td key={i} className={`py-2 px-2 whitespace-nowrap ${i < leftCols ? 'text-left' : 'text-right tabular-nums text-fg/70'}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Persisted stats of the chosen period: games, online funnel, CPU and ranking. */
function PeriodSections({ per, m }: { per: PeriodData; m: MongoData }) {
  const t = per.daily.totals;
  const n = (k: string) => t[k] ?? 0;
  const periodHint = per.days === 1 ? 'hoje, horário de Brasília' : `últimos ${per.days} dias, horário de Brasília`;
  const humanGames = per.winners.X + per.winners.O;

  return (
    <>
      <Section title="Período" hint={`${periodHint} · salvo no banco`}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Partidas" value={per.games} sub="todos os modos" />
          <StatCard label="Conexões online" value={n('socket_connections')} sub={`pico de ${per.daily.peakConnections} ao mesmo tempo`} />
          <StatCard label="Ranqueados ativos" value={per.ranked.active} sub={`${per.ranked.newPlayers} novos no período`} />
          <StatCard label="Reinícios do servidor" value={n('server_starts')} sub="o Render dorme sem acesso" />
        </div>

        <div className={`grid gap-4 [&>*]:min-w-0 ${per.days > 1 ? 'md:grid-cols-2' : ''}`}>
          {per.days > 1 && (
            <div className="card">
              <CardTitle>Partidas por dia</CardTitle>
              <ColumnChart
                tickEvery={per.days <= 7 ? 1 : per.days <= 30 ? 5 : 15}
                items={per.perDay.map((d) => ({
                  key: d.day,
                  label: formatDay(d.day, per.days <= 7),
                  value: d.total,
                  title: `${formatDay(d.day)}: ${d.total} partida(s)${
                    d.total ? ` (${Object.entries(d.byMode).map(([mode, c]) => `${modeLabel(mode)} ${c}`).join(', ')})` : ''
                  }`,
                }))}
              />
            </div>
          )}
          <div className="card">
            <CardTitle>Por hora do dia</CardTitle>
            <ColumnChart
              tickEvery={3}
              barClass="bg-teal-600"
              items={per.perHour.map((v, h) => ({ key: String(h), label: `${h}h`, value: v, title: `${h}h–${h}h59: ${v} partida(s)` }))}
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 [&>*]:min-w-0">
          <div className="card">
            <CardTitle>Por modo</CardTitle>
            <Table
              head={['Modo', 'Partidas', 'Abandono', 'Duração média', 'Jogadas média']}
              rows={per.byMode.map((b) => [
                modeLabel(b.mode),
                b.count,
                pct(b.abandoned, b.count),
                b.avgDuration === null ? '—' : formatDuration(b.avgDuration),
                b.avgMoves ?? '—',
              ])}
            />
            <p className="text-fg/60 text-xs mt-3">Duração e jogadas não contam as partidas abandonadas.</p>
          </div>
          <div className="card">
            <CardTitle>Quem vence entre duas pessoas: X (começa) vs O</CardTitle>
            <BarChart
              data={{ X: per.winners.X, O: per.winners.O }}
              labelFor={(k) => `Vitórias de ${k}`}
              barClass={(k) => (k === 'X' ? 'bg-piece-x' : 'bg-piece-o')}
              format={(v) => `${v} · ${pct(v, humanGames)}`}
              labelWidth="w-24"
              sort={false}
              showZero
            />
            <p className="text-fg/60 text-xs mt-3">
              Sem abandonos e sem partidas contra a CPU. Se X vence muito mais, quem começa tem vantagem.
            </p>
          </div>
        </div>
      </Section>

      <Section title="Online" hint={periodHint}>
        <div className="card">
          <CardTitle>Filas</CardTitle>
          <Table
            head={['Fila', 'Buscas', 'Pareadas', 'Contra a CPU', 'Desistiram', 'Sem oponente', 'Espera média']}
            rows={['quickmatch', 'ranked'].map((q) => {
              const instant = n(`mm_${q}_instant`);
              const matched = n(`mm_${q}_matched`);
              const cancelled = n(`mm_${q}_cancelled`);
              const timeout = n(`mm_${q}_timeout`);
              const bot = n(`mm_${q}_bot`);
              const searches = instant + matched + cancelled + timeout + bot;
              const waits = n(`mm_${q}_wait_count`);
              return [
                QUEUE_LABEL[q],
                searches,
                `${instant + matched} (${pct(instant + matched, searches)})`,
                q === 'ranked' ? `${bot} (${pct(bot, searches)})` : '—',
                `${cancelled} (${pct(cancelled, searches)})`,
                `${timeout} (${pct(timeout, searches)})`,
                waits ? formatDuration(n(`mm_${q}_wait_sum`) / waits) : '—',
              ];
            })}
          />
          <p className="text-fg/60 text-xs mt-3">
            Cada busca é um jogador entrando na fila. A espera média é de quem esperou até achar alguém; quem já encontrou
            alguém esperando é pareado na hora. “Contra a CPU” = jogador em classificação que esperou 15 s sem ninguém.
            Muitos “sem oponente” = pouca gente online ao mesmo tempo.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Salas criadas" value={n('rooms_created')} sub="online com amigo" />
          <StatCard label="Amigo entrou" value={n('rooms_joined')} sub={`${pct(n('rooms_joined'), n('rooms_created'))} das salas`} />
          <StatCard
            label="Entrada falhou"
            value={n('room_join_not_found') + n('room_join_full')}
            sub={`código errado ${n('room_join_not_found')} · sala cheia ${n('room_join_full')}`}
          />
          <StatCard
            label="Revanches"
            value={n('rematches_online') + n('rematches_quickmatch') + n('rematches_ranked')}
            sub={`amigo ${n('rematches_online')} · rápida ${n('rematches_quickmatch')} · ranq. ${n('rematches_ranked')}`}
          />
        </div>
      </Section>

      <Section title="vs CPU — taxa de vitória do jogador" hint={periodHint}>
        <div className="card">
          <Table
            head={['Dificuldade', 'Partidas', 'Jogador venceu', 'Jogando de X', 'Jogando de O']}
            empty="Nenhuma partida contra a CPU no período."
            rows={per.cpu.map((r) => [
              DIFF_LABEL[r.difficulty] ?? r.difficulty,
              r.total,
              pct(r.humanWins, r.total),
              `${pct(r.asX.humanWins, r.asX.total)} de ${r.asX.total}`,
              `${pct(r.asO.humanWins, r.asO.total)} de ${r.asO.total}`,
            ])}
          />
          <p className="text-fg/60 text-xs mt-3">
            Ideal: a taxa cai a cada nível. Se “Fácil” fica abaixo de ~60%, a CPU está difícil demais para iniciantes.
          </p>
        </div>
      </Section>

      <Section title="Ranking">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <StatCard label="Jogadores ranqueados" value={m.rankedPlayers} sub="classificados (5+ partidas)" />
          <StatCard label="Em classificação" value={m.inPlacement ?? '—'} sub="jogaram de 1 a 4 ranqueadas" />
          <StatCard label="Classificações concluídas" value={n('placement_completed')} sub={periodHint} />
          <StatCard label="ELO médio" value={m.avgElo ?? '—'} sub="dos classificados · começa em 1000" />
          <StatCard label="Resultados aplicados" value={n('elo_applied')} sub={periodHint} />
          <StatCard
            label="Falhas de ELO"
            value={n('elo_failed') + n('elo_skipped')}
            sub={`erro ${n('elo_failed')} · sem id ${n('elo_skipped')}`}
          />
        </div>
        <div className="grid md:grid-cols-2 gap-4 [&>*]:min-w-0">
          <div className="card">
            <CardTitle>Distribuição de ELO</CardTitle>
            <BarChart
              data={Object.fromEntries(per.ranked.eloDistribution.map((b) => [b.label, b.count]))}
              sort={false}
              showZero
              barClass="bg-amber-600"
            />
          </div>
          <div className="card">
            <CardTitle>Ranqueadas jogadas por jogador</CardTitle>
            <BarChart
              data={Object.fromEntries(per.ranked.gamesPerPlayer.map((b) => [b.label, b.count]))}
              labelFor={(k) => `${k} partida${k === '1' ? '' : 's'}`}
              sort={false}
              showZero
              barClass="bg-amber-600"
            />
            <p className="text-fg/60 text-xs mt-3">Quem joga mais de uma vez voltou: é o sinal mais simples de retenção.</p>
          </div>
        </div>
        <div className="card">
          <CardTitle>Top 10</CardTitle>
          <Table
            head={['#', 'Jogador', 'ELO', 'V', 'D', 'Aproveitamento']}
            leftCols={2}
            empty="Ninguém jogou ranqueada ainda."
            rows={m.leaderboard.map((pl, i) => [
              i + 1,
              <span key="n" className="font-semibold text-fg">{pl.name}</span>,
              pl.elo,
              pl.rankedWins,
              pl.rankedLosses,
              pct(pl.rankedWins, pl.rankedWins + pl.rankedLosses),
            ])}
          />
        </div>
      </Section>
    </>
  );
}

export default function AdminDashboard() {
  const [password, setPassword] = useState(() => {
    try { return sessionStorage.getItem(SESSION_KEY) ?? ''; } catch { return ''; }
  });
  const [authed, setAuthed] = useState(() => password !== '');
  const [error, setError] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [days, setDays] = useState(7);

  const fetchData = useCallback(async (pw: string, periodDays: number) => {
    const apiOrigin = import.meta.env.VITE_API_URL ?? '';
    setLoading(true);
    try {
      const res = await fetch(`${apiOrigin}/api/admin/dashboard?days=${periodDays}`, {
        headers: { 'x-admin-password': pw },
      });
      if (res.status === 401) {
        setAuthed(false);
        sessionStorage.removeItem(SESSION_KEY);
        setError('Sessão expirada. Faça login novamente.');
        return;
      }
      if (!res.ok) {
        setError(res.status === 429 ? 'Limite de requisições atingido — aguarde um minuto.' : 'Erro ao carregar dados.');
        return;
      }
      setData((await res.json()) as DashboardData);
      setLastRefresh(new Date());
      setError('');
    } catch {
      setError('Servidor indisponível.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authed || !password) return;
    fetchData(password, days);
    const interval = setInterval(() => fetchData(password, days), REFRESH_MS);
    return () => clearInterval(interval);
    // password only changes while logged out; re-running on every keystroke is not wanted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, days, fetchData]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    const apiOrigin = import.meta.env.VITE_API_URL ?? '';
    try {
      const res = await fetch(`${apiOrigin}/api/admin/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        sessionStorage.setItem(SESSION_KEY, password);
        setAuthed(true);
      } else {
        setError(res.status === 429 ? 'Muitas tentativas. Aguarde um minuto.' : 'Senha incorreta.');
      }
    } catch {
      setError('Servidor indisponível.');
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setAuthed(false);
    setPassword('');
    setData(null);
  }

  if (!authed) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <motion.div
          className="card w-full max-w-sm"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className="text-xl font-black mb-1">🔒 Admin</h1>
          <p className="text-fg/60 text-sm mb-6">Acesso restrito ao painel de métricas</p>

          {error && (
            <div role="alert" className="bg-red-500/20 border border-red-500/40 rounded-xl px-4 py-2 mb-4 text-danger text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="password"
              className="input"
              placeholder="Senha de admin"
              aria-label="Senha de admin"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn-primary w-full" disabled={!password}>
              Entrar
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  const p = data?.prometheus;
  const m = data?.mongo;
  const per = m?.period;
  const access = data?.accessSummary;

  const startedTotal = sum(p?.gamesStarted);
  const finishedTotal = sum(p?.gamesWon);
  const abandonedTotal = sum(p?.gamesAbandoned);
  const queued = sum(p?.queueSizes);
  const latency = Object.entries(p?.httpLatency ?? {}).sort((a, b) => b[1].count - a[1].count).slice(0, 10);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-8 space-y-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black">📊 Painel Admin</h1>
          <p className="text-fg/60 text-xs mt-1">
            {lastRefresh
              ? `Atualizado às ${lastRefresh.toLocaleTimeString('pt-BR')} · atualiza a cada 15s`
              : 'Carregando…'}
            {p && ` · servidor no ar há ${formatDuration(p.uptimeSeconds)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Período" className="flex rounded-xl border border-fg/10 overflow-hidden">
            {PERIODS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                aria-pressed={days === opt.days}
                onClick={() => setDays(opt.days)}
                className={`text-sm px-3 py-2 ${days === opt.days ? 'bg-accent text-white font-semibold' : 'text-fg/70 hover:bg-fg/5'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button onClick={() => fetchData(password, days)} className="btn-ghost text-sm px-4 py-2" disabled={loading}>
            {loading ? 'Atualizando…' : '↺ Atualizar'}
          </button>
          <button onClick={handleLogout} className="btn-ghost text-sm px-4 py-2">
            Sair
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-red-500/20 border border-red-500/40 rounded-xl px-4 py-2 text-danger text-sm">
          {error}
        </div>
      )}

      {!data && loading && <p className="text-fg/60 text-sm text-center py-12">Carregando métricas…</p>}

      {data && p && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-10">
          {/* ── Agora ─────────────────────────────────────────────── */}
          <Section title="Agora">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                label="Conexões ativas"
                value={p.activeConnections}
                sub={p.peakConnections !== undefined ? `pico de ${p.peakConnections} desde o reinício` : 'sockets abertos'}
              />
              <StatCard label="Salas abertas" value={p.activeRooms} sub="partidas online + salas esperando" />
              <StatCard
                label="Na fila"
                value={queued}
                sub={`rápida ${p.queueSizes.quickmatch ?? 0} · ranqueada ${p.queueSizes.ranked ?? 0}`}
              />
              <StatCard label="Partidas (24h)" value={m ? m.gamesLast24h : '—'} sub={m ? 'salvas no banco' : 'MongoDB offline'} />
            </div>
          </Section>

          {m && per && <PeriodSections per={per} m={m} />}
          {!m && (
            <p className="card text-fg/60 text-sm">MongoDB offline — período, histórico, ranking e partidas salvas indisponíveis.</p>
          )}

          {/* ── Desde o reinício ───────────────────────────────────── */}
          <Section title="Desde o último reinício" hint="contadores em memória — zeram quando o servidor reinicia">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="Iniciadas" value={startedTotal} />
              <StatCard label="Finalizadas" value={finishedTotal} sub="com vencedor, inclusive por abandono" />
              <StatCard label="Abandonadas" value={abandonedTotal} sub={`${pct(abandonedTotal, finishedTotal)} das finalizadas`} />
              <StatCard label="Revanches" value={sum(p.rematches)} />
            </div>
            <div className="card">
              <Table
                head={['Modo', 'Iniciadas', 'Finalizadas', 'Abandono', 'Duração média', 'Jogadas média']}
                rows={Object.keys({ ...p.gamesStarted, ...p.gamesWon })
                  .sort((a, b) => (p.gamesStarted[b] ?? 0) - (p.gamesStarted[a] ?? 0))
                  .map((mode) => [
                    modeLabel(mode),
                    p.gamesStarted[mode] ?? 0,
                    p.gamesWon[mode] ?? 0,
                    pct(p.gamesAbandoned[mode] ?? 0, p.gamesWon[mode] ?? 0),
                    p.avgDuration[mode] ? formatDuration(p.avgDuration[mode].avg) : '—',
                    p.avgMoves[mode]?.avg ?? '—',
                  ])}
              />
              <p className="text-fg/60 text-xs mt-3">
                Online, “iniciadas” sem “finalizadas” são partidas em andamento ou em que os dois saíram juntos.
              </p>
            </div>
          </Section>

          {/* ── Servidor ──────────────────────────────────────────── */}
          <Section
            title="Servidor (HTTP)"
            hint={`desde o reinício: ${p.totalHttpRequests} requisições · ${p.httpErrors} erros 5xx (${pct(p.httpErrors, p.totalHttpRequests)})`}
          >
            {per && (
              <div className="grid grid-cols-2 gap-3">
                <StatCard label="Erros 5xx" value={per.daily.totals.http_5xx ?? 0} sub="no período" />
                <StatCard label="Limite de requisições (429)" value={per.daily.totals.http_429 ?? 0} sub="no período" />
              </div>
            )}
            <div className="card">
              <CardTitle>Tempo de resposta por rota</CardTitle>
              <Table
                head={['Rota', 'Requisições', 'Média', 'p95']}
                rows={latency.map(([route, l]) => [
                  <span key="r" className="font-mono text-xs">{route}</span>,
                  l.count,
                  `${l.avgMs} ms`,
                  l.p95Ms === null ? '> 5 s' : `≤ ${l.p95Ms} ms`,
                ])}
              />
              <p className="text-fg/60 text-xs mt-3">
                p95: 95% das requisições respondem até esse tempo (limite da faixa do histograma). Inclui o próprio painel.
              </p>
            </div>
          </Section>

          {/* ── Acessos ───────────────────────────────────────────── */}
          {access && access.total > 0 && (
            <Section
              title="Acessos"
              hint={`últimos ${access.total} acessos em memória${
                access.oldest ? `, desde ${new Date(access.oldest).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''
              } · sem o painel`}
            >
              <div className="grid md:grid-cols-2 gap-4 [&>*]:min-w-0">
                <div className="card">
                  <CardTitle>Por país</CardTitle>
                  <BarChart data={access.byCountry} labelFor={countryName} limit={10} format={(v) => `${v} · ${pct(v, access.total)}`} />
                </div>
                <div className="card">
                  <CardTitle>Cidades com mais acessos</CardTitle>
                  <Table head={['Cidade', 'Acessos']} rows={access.topPlaces.map((pl) => [pl.place, pl.count])} />
                </div>
              </div>
            </Section>
          )}

          {data.recentAccesses.length > 0 && (
            <Section title="Acessos recentes">
              <div className="card">
                <Table
                  head={['IP (anonimizado)', 'País', 'Cidade / Região', 'Rota', 'Horário']}
                  leftCols={4}
                  rows={data.recentAccesses.slice(0, 50).map((entry) => [
                    <span key="ip" className="font-mono text-xs">{entry.anonymizedIp}</span>,
                    entry.country ?? '—',
                    [entry.city, entry.region].filter(Boolean).join(', ') || '—',
                    <span key="r" className="font-mono text-xs">{entry.method} {entry.route}</span>,
                    new Date(entry.timestamp).toLocaleTimeString('pt-BR'),
                  ])}
                />
              </div>
            </Section>
          )}

          {/* ── Últimas partidas ──────────────────────────────────── */}
          {m && (
            <Section title="Últimas 10 partidas" hint={`${m.totalGames} partidas salvas no total`}>
              <div className="card">
                <Table
                  head={['Modo', 'Vencedor', 'Jogadas', 'Duração', 'Data']}
                  rows={m.recentGames.map((g) => [
                    <span key="m">
                      {modeLabel(g.mode)}
                      {g.difficulty && <span className="text-fg/60"> · {DIFF_LABEL[g.difficulty] ?? g.difficulty}</span>}
                      {g.abandoned && <span className="text-warn"> · abandono</span>}
                    </span>,
                    g.winner === 'none' ? '—' : g.winner,
                    g.moveCount,
                    formatDuration(g.durationSeconds),
                    new Date(g.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
                  ])}
                />
              </div>
            </Section>
          )}
        </motion.div>
      )}
    </div>
  );
}
