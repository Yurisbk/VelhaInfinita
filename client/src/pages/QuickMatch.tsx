import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import PlayerSetup, { PlayerConfig } from '../components/PlayerSetup';
import OnlineMatch, { ConnectionNotice, ErrorBanner, SearchingCard } from '../components/OnlineMatch';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { useI18n } from '../i18n/I18nContext';

export default function QuickMatch() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const match = useMatchSocket();
  const [playerConfig, setPlayerConfig] = useState<PlayerConfig | null>(null);
  const { phase } = match;

  function handleSearch(cfg: PlayerConfig) {
    setPlayerConfig(cfg);
    match.search('quickmatch', { name: cfg.player1Name, symbol: cfg.mySymbol });
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 gap-6">
      <m.h1
        className="text-2xl font-black text-center"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {t.quick.title}
      </m.h1>

      <ConnectionNotice message={match.connectionNotice} />
      <ErrorBanner message={match.error} />

      {/* No AnimatePresence here: phase changes must render immediately, even in a background tab */}
        {phase === 'idle' && (
          <m.div
            key="setup"
            className="w-full flex flex-col items-center gap-4"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <PlayerSetup
              mode="online"
              submitLabel={t.quick.search}
              symbolHint={t.quick.symbolHint}
              onConfirm={handleSearch}
              onBack={() => navigate('/')}
            />
            <p className="text-fg/60 text-xs text-center max-w-xs">
              {t.quick.pairing}
            </p>
          </m.div>
        )}

        {phase === 'searching' && (
          <SearchingCard
            title={t.quick.searching}
            queuePosition={match.queuePosition}
            onCancel={match.cancelSearch}
          />
        )}

        {(phase === 'playing' || phase === 'ended') && (
          <OnlineMatch match={match} myName={playerConfig?.player1Name || t.common.you} />
        )}
    </div>
  );
}
