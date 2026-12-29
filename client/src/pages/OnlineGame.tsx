import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import PlayerSetup, { PlayerConfig } from '../components/PlayerSetup';
import OnlineMatch, { ConnectionNotice, ErrorBanner } from '../components/OnlineMatch';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { useI18n } from '../i18n/I18nContext';

export default function OnlineGame() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const match = useMatchSocket();
  const [playerConfig, setPlayerConfig] = useState<PlayerConfig | null>(null);
  const [inputCode, setInputCode] = useState('');
  const [copied, setCopied] = useState(false);

  const myName = playerConfig?.player1Name || t.common.you;
  const { phase } = match;

  function handleJoin() {
    if (inputCode.trim().length < 4 || !playerConfig) return;
    match.joinRoom(inputCode, playerConfig.player1Name);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(match.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — the code is visible anyway */
    }
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 gap-6">
      <m.h1
        className="text-2xl font-black text-center"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {t.online.title}
      </m.h1>

      <ConnectionNotice message={match.connectionNotice} />
      <ErrorBanner message={match.error} />

      {/* No AnimatePresence here: phase changes must render immediately, even in a background tab */}
        {!playerConfig && (
          <m.div key="setup" className="w-full flex justify-center" exit={{ opacity: 0 }}>
            <PlayerSetup
              mode="online"
              submitLabel={t.common.continue}
              symbolHint={t.online.symbolHint}
              onConfirm={setPlayerConfig}
              onBack={() => navigate('/')}
            />
          </m.div>
        )}

        {playerConfig && phase === 'idle' && (
          <m.div
            key="lobby"
            className="card w-full max-w-sm flex flex-col gap-4"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              onClick={() => match.createRoom(playerConfig.player1Name, playerConfig.mySymbol)}
              className="btn-primary w-full"
            >
              {t.online.createRoom}
            </button>

            <div className="flex items-center gap-3 text-fg/60 text-xs">
              <span className="flex-1 h-px bg-fg/10" /> {t.common.or} <span className="flex-1 h-px bg-fg/10" />
            </div>

            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => { e.preventDefault(); handleJoin(); }}
            >
              <input
                type="text"
                className="input uppercase tracking-widest text-center font-bold"
                placeholder={t.online.codePlaceholder}
                aria-label={t.online.roomCode}
                maxLength={4}
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              />
              <button type="submit" className="btn-secondary w-full" disabled={inputCode.length < 4}>
                {t.online.joinRoom}
              </button>
            </form>

            <button onClick={() => setPlayerConfig(null)} className="btn-ghost w-full text-sm">
              {t.common.back}
            </button>
          </m.div>
        )}

        {phase === 'waiting' && (
          <m.div
            key="waiting"
            className="card w-full max-w-sm text-center space-y-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <p className="text-fg/60 animate-pulse">{t.online.waiting}</p>
            <div className="bg-primary/20 rounded-2xl py-6 px-4">
              <p className="text-xs text-fg/60 mb-2">{t.online.roomCode}</p>
              <p className="text-5xl font-black tracking-widest text-accent select-all">{match.roomCode}</p>
            </div>
            <button onClick={handleCopy} className="btn-primary w-full text-sm">
              {copied ? t.online.copied : t.online.copy}
            </button>
            <p className="text-sm text-fg/60">{t.online.share}</p>
            <button onClick={match.leave} className="btn-ghost w-full text-sm">
              {t.common.cancel}
            </button>
          </m.div>
        )}

        {(phase === 'playing' || phase === 'ended') && (
          <OnlineMatch match={match} myName={myName} />
        )}
    </div>
  );
}
