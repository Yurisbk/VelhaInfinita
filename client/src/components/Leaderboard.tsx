import { PlayerStats } from '../services/api';
import { useI18n } from '../i18n/I18nContext';

interface LeaderboardProps {
  players: PlayerStats[] | null;
  /** Highlights this name (best effort — names are not unique) */
  highlightName?: string;
}

const MEDALS = ['🥇', '🥈', '🥉'];

export default function Leaderboard({ players, highlightName }: LeaderboardProps) {
  const { t } = useI18n();
  if (players === null) {
    return <p className="text-fg/60 text-sm text-center py-2">{t.ranked.loading}</p>;
  }
  if (players.length === 0) {
    return (
      <p className="text-fg/60 text-sm text-center py-2">
        {t.ranked.empty}
      </p>
    );
  }
  return (
    <ol className="space-y-1">
      {players.map((p, i) => (
        <li
          key={`${p.name}-${i}`}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
            highlightName && p.name === highlightName ? 'bg-yellow-500/15' : 'bg-fg/5'
          }`}
        >
          <span className="w-6 text-center shrink-0">{MEDALS[i] ?? `${i + 1}`}</span>
          <span className="flex-1 min-w-0 truncate font-semibold">{p.name}</span>
          <span className="text-fg/60 text-xs shrink-0 tabular-nums">
            {t.ranked.record(p.rankedWins, p.rankedLosses)}
          </span>
          <span className="w-12 text-right font-black text-gold shrink-0 tabular-nums">{p.elo}</span>
        </li>
      ))}
    </ol>
  );
}
