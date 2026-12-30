import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent, within } from '@testing-library/react';
import AdminDashboard from '../pages/AdminDashboard';

const prometheus = {
  uptimeSeconds: 120,
  activeConnections: 2,
  peakConnections: 5,
  activeRooms: 1,
  queueSizes: { quickmatch: 1, ranked: 0 },
  gamesStarted: { online: 3 },
  gamesWon: { online: 2 },
  gamesAbandoned: { online: 1 },
  rematches: {},
  avgDuration: {},
  avgMoves: {},
  eloUpdates: {},
  httpRequests: { '/api/health': 4 },
  httpLatency: { '/api/health': { count: 4, avgMs: 3, p95Ms: 5 } },
  totalHttpRequests: 4,
  httpErrors: 0,
};

const perDay = ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'].map(
  (day, i) => ({ day, total: [5, 0, 1, 9, 0, 0, 2][i], byMode: {} }),
);

const period = {
  days: 7,
  games: 17,
  byMode: [{ mode: 'cpu', count: 10, abandoned: 0, avgDuration: 40, avgMoves: 8.5 }],
  perDay,
  perHour: Array.from({ length: 24 }, (_, h) => (h === 21 ? 4 : 0)),
  winners: { X: 3, O: 1 },
  cpu: [{ difficulty: 'easy', total: 4, humanWins: 3, asX: { total: 2, humanWins: 2 }, asO: { total: 2, humanWins: 1 } }],
  ranked: {
    active: 2,
    newPlayers: 1,
    eloDistribution: [{ label: '1000–1049', count: 2 }],
    gamesPerPlayer: [{ label: '1', count: 1 }, { label: '2–4', count: 1 }],
  },
  daily: {
    // 10 searches: 3 instant + 3 matched = 6 paired, 2 gave up, 2 timed out; 3 waits summing 30 s.
    totals: {
      socket_connections: 12,
      mm_quickmatch_instant: 3,
      mm_quickmatch_matched: 3,
      mm_quickmatch_cancelled: 2,
      mm_quickmatch_timeout: 2,
      mm_quickmatch_wait_sum: 30,
      mm_quickmatch_wait_count: 3,
      rooms_created: 4,
      rooms_joined: 3,
    },
    peakConnections: 5,
    perDay: [],
  },
};

const mongo = { totalGames: 20, gamesLast24h: 2, recentGames: [], rankedPlayers: 2, avgElo: 1010, leaderboard: [], period };
const accessSummary = { total: 3, oldest: '2026-12-29T10:00:00Z', byCountry: { BR: 2, PT: 1 }, topPlaces: [] };

function respond(body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sessionStorage.setItem('ttt_admin_pw', 'secret');
  fetchMock = vi.fn(() => respond({ prometheus, mongo, recentAccesses: [], accessSummary }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('Painel admin', () => {
  it('pede 7 dias e troca de período pelo seletor', async () => {
    render(<AdminDashboard />);
    await screen.findByText('Partidas por dia');
    expect(fetchMock.mock.calls[0][0]).toContain('/api/admin/dashboard?days=7');

    fireEvent.click(screen.getByRole('button', { name: '30 dias' }));
    await waitFor(() => expect(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0]).toContain('?days=30'));
    expect(screen.getByRole('button', { name: '30 dias' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('mostra os dias em ordem cronológica, inclusive os sem partida', async () => {
    render(<AdminDashboard />);
    const chart = (await screen.findByText('Partidas por dia')).parentElement!;
    const bars = within(chart).getAllByRole('listitem').map((el) => el.getAttribute('title'));
    expect(bars).toHaveLength(7);
    expect(bars[0]).toMatch(/23\/12: 5 partida/);
    expect(bars[1]).toMatch(/24\/12: 0 partida/);
    expect(bars[6]).toMatch(/29\/12: 2 partida/);
  });

  it('calcula pareadas, desistências e espera média da fila', async () => {
    render(<AdminDashboard />);
    const row = (await screen.findAllByText('Partida rápida')).map((el) => el.closest('tr')).find(Boolean)!;
    const cells = within(row).getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toEqual(['Partida rápida', '10', '6 (60%)', '—', '2 (20%)', '2 (20%)', '10s']);
  });

  it('mostra o nome do país e o tempo de resposta por rota', async () => {
    render(<AdminDashboard />);
    expect(await screen.findByText('Brasil')).toBeInTheDocument();
    expect(screen.getByText('≤ 5 ms')).toBeInTheDocument();
  });

  it('não quebra com o servidor antigo, sem período', async () => {
    fetchMock.mockImplementation(() =>
      respond({ prometheus: { ...prometheus, peakConnections: undefined, httpLatency: undefined }, mongo: { ...mongo, period: undefined }, recentAccesses: [] }),
    );
    render(<AdminDashboard />);
    expect(await screen.findByText('Desde o último reinício')).toBeInTheDocument();
    expect(screen.queryByText('Partidas por dia')).not.toBeInTheDocument();
  });
});
