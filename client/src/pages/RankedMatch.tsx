import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import PlayerSetup, { PlayerConfig } from '../components/PlayerSetup';
import OnlineMatch, { ConnectionNotice, ErrorBanner, SearchingCard } from '../components/OnlineMatch';
import Leaderboard from '../components/Leaderboard';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { usePlayer } from '../context/PlayerContext';
import { api, PlayerStats } from '../services/api';
import { useI18n } from '../i18n/I18nContext';

export default function RankedMatch() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { playerId, playerName, hasConsented, mayHaveProfile, profileVersion } = usePlayer();
  const match = useMatchSocket();
  const [playerConfig, setPlayerConfig] = useState<PlayerConfig | null>(null);
  const [me, setMe] = useState<PlayerStats | null>(null);
  const [leaderboard, setLeaderboard] = useState<PlayerStats[] | null>(null);
  const { phase } = match;
  // No profile yet (never played ranked, or the lookup failed) means placement game 1.
  const placement = me ? me.placement ?? null : { played: 0, total: 5 };

  // Refresh ranking whenever we are back on the setup screen (e.g. after a game), and again when the server
  // applies a result that arrives later (giving up mid-game: elo_update comes after the screen is back).
  useEffect(() => {
    if (phase !== 'idle') return;
    let cancelled = false;
    // Same rule as Home: no lookup by id before consent, nor for a fresh id with no profile yet.
    if (hasConsented && mayHaveProfile) api.getPlayer(playerId).then((p) => { if (!cancelled) setMe(p); });
    else setMe(null);
    api.getLeaderboard()
      .then((list) => { if (!cancelled) setLeaderboard(list); })
      .catch(() => { if (!cancelled) setLeaderboard([]); });
    return () => { cancelled = true; };
  }, [phase, playerId, hasConsented, mayHaveProfile, profileVersion]);

  function handleSearch(cfg: PlayerConfig) {
    setPlayerConfig(cfg);
    match.search('ranked', { name: cfg.player1Name, symbol: cfg.mySymbol, playerId });
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 gap-6">
      <m.h1
        className="text-2xl font-black text-center"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {t.ranked.title}
      </m.h1>

      <ConnectionNotice message={match.connectionNotice} />
      <ErrorBanner message={match.error} />

      {/* No AnimatePresence here: phase changes must render immediately, even in a background tab */}
        {phase === 'idle' && (
          <m.div
            key="setup"
            className="w-full flex flex-col items-center gap-6"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="card w-full max-w-sm flex items-center justify-around text-center py-4">
              <div>
                <p className="text-2xl font-black text-gold tabular-nums">{me?.elo ?? 1000}</p>
                <p className="text-fg/60 text-xs mt-1">{t.ranked.yourElo}</p>
              </div>
              <div className="w-px h-8 bg-fg/10" />
              {placement ? (
                <div>
                  <p className="text-2xl font-black tabular-nums">{placement.played}/{placement.total}</p>
                  <p className="text-fg/60 text-xs mt-1">{t.ranked.placement}</p>
                </div>
              ) : (
                <div>
                  <p className="text-2xl font-black tabular-nums">{me?.rank ? `#${me.rank}` : '—'}</p>
                  <p className="text-fg/60 text-xs mt-1">{t.ranked.position}</p>
                </div>
              )}
              <div className="w-px h-8 bg-fg/10" />
              <div>
                <p className="text-2xl font-black tabular-nums">
                  <span className="text-win">{me?.rankedWins ?? 0}</span>
                  <span className="text-fg/60 text-base"> / </span>
                  <span className="text-loss">{me?.rankedLosses ?? 0}</span>
                </p>
                <p className="text-fg/60 text-xs mt-1">{t.ranked.winLoss}</p>
              </div>
            </div>

            <PlayerSetup
              mode="online"
              submitLabel={t.ranked.search}
              symbolHint={t.quick.symbolHint}
              onConfirm={handleSearch}
              onBack={() => navigate('/')}
            />

            <div className="card w-full max-w-sm space-y-3">
              <p className="font-bold text-sm text-fg/70">{t.ranked.top10}</p>
              <Leaderboard players={leaderboard} highlightName={me ? me.name : playerName} />
              <p className="text-fg/60 text-xs text-center">
                {t.ranked.rules}
              </p>
            </div>
          </m.div>
        )}

        {phase === 'searching' && (
          <SearchingCard
            title={t.ranked.searching}
            queuePosition={match.queuePosition}
            onCancel={match.cancelSearch}
            spinnerClass="border-gold"
            hint={placement ? t.ranked.botHint : undefined}
          />
        )}

        {(phase === 'playing' || phase === 'ended') && (
          <OnlineMatch
            match={match}
            myName={playerConfig?.player1Name || t.common.you}
            accentClass="bg-yellow-500/30 text-gold"
          />
        )}
    </div>
  );
}
