import { useState, FormEvent } from 'react';
import { m } from 'framer-motion';
import { usePlayer } from '../context/PlayerContext';
import { useI18n } from '../i18n/I18nContext';

export type SetupMode = 'local' | 'cpu' | 'online';

interface PlayerSetupProps {
  mode: SetupMode;
  onConfirm: (config: PlayerConfig) => void;
  onBack?: () => void;
  /** Explains how the chosen symbol is used (online modes) */
  symbolHint?: string;
  submitLabel?: string;
}

export interface PlayerConfig {
  /** Name of player 1 (or the human player in CPU/online mode) */
  player1Name: string;
  /** Name of player 2 (only used in local mode) */
  player2Name?: string;
  /** Symbol chosen by the human player (CPU = opposite, local = X always starts) */
  mySymbol: 'X' | 'O';
}

export default function PlayerSetup({ mode, onConfirm, onBack, symbolHint, submitLabel }: PlayerSetupProps) {
  const { playerName } = usePlayer();
  const { t } = useI18n();
  const [p1, setP1] = useState(playerName || '');
  const [p2, setP2] = useState('');
  const [symbol, setSymbol] = useState<'X' | 'O'>('X');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedP1 = p1.trim() || t.common.player1;
    const trimmedP2 = p2.trim() || t.common.player2;
    onConfirm({
      player1Name: trimmedP1,
      player2Name: mode === 'local' ? trimmedP2 : undefined,
      mySymbol: symbol,
    });
  }

  return (
    <m.div
      className="card w-full max-w-sm space-y-6"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm text-fg/60 mb-1">
            {mode === 'local' ? t.setup.player1Label : t.setup.yourName}
          </label>
          <input
            type="text"
            className="input"
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            placeholder={mode === 'local' ? t.common.player1 : t.setup.yourName}
            maxLength={20}
            autoFocus
          />
        </div>

        {mode === 'local' && (
          <div>
            <label className="block text-sm text-fg/60 mb-1">{t.setup.player2Label}</label>
            <input
              type="text"
              className="input"
              value={p2}
              onChange={(e) => setP2(e.target.value)}
              placeholder={t.common.player2}
              maxLength={20}
            />
          </div>
        )}

        {mode !== 'local' && (
          <div>
            <label className="block text-sm text-fg/60 mb-2">{t.setup.playAs}</label>
            <div className="flex gap-3">
              {(['X', 'O'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSymbol(s)}
                  className={`flex-1 py-3 rounded-xl font-black text-lg transition-all ${
                    symbol === s
                      ? s === 'X'
                        ? 'bg-piece-x/20 border-2 border-piece-x text-piece-x'
                        : 'bg-piece-o/20 border-2 border-piece-o text-piece-o'
                      : 'bg-fg/5 border-2 border-fg/10 text-fg/60 hover:border-fg/30'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <p className="text-xs text-fg/60 mt-2 text-center">
              {mode === 'cpu'
                ? symbol === 'X' ? t.setup.cpuYouFirst : t.setup.cpuCpuFirst
                : symbolHint ?? t.setup.xStarts}
            </p>
          </div>
        )}

        <button type="submit" className="btn-primary w-full">
          {submitLabel ?? t.common.play}
        </button>

        {onBack && (
          <button type="button" onClick={onBack} className="btn-ghost w-full text-sm">
            {t.common.back}
          </button>
        )}
      </form>
    </m.div>
  );
}
