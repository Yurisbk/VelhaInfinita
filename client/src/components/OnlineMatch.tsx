import { m, AnimatePresence } from 'framer-motion';
import Board from './Board';
import GameStatus from './GameStatus';
import { MatchSocket } from '../hooks/useMatchSocket';
import { useI18n } from '../i18n/I18nContext';

export function ErrorBanner({ message }: { message: string }) {
  return (
    <AnimatePresence>
      {message && (
        <m.div
          role="alert"
          className="w-full max-w-sm bg-red-500/20 border border-red-500/50 rounded-xl px-4 py-3 text-danger text-sm text-center"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
        >
          {message}
        </m.div>
      )}
    </AnimatePresence>
  );
}

/** Connection state of the online screens; the live region stays mounted so screen readers hear changes. */
export function ConnectionNotice({ message }: { message: string }) {
  return (
    <p role="status" className="text-fg/60 text-sm text-center min-h-5">
      {message}
    </p>
  );
}

interface SearchingCardProps {
  title: string;
  queuePosition: number;
  onCancel: () => void;
  spinnerClass?: string;
  /** Replaces the "expires in 60 s" line (e.g. placement: the CPU comes in after 15 s) */
  hint?: string;
}

export function SearchingCard({ title, queuePosition, onCancel, spinnerClass = 'border-primary', hint }: SearchingCardProps) {
  const { t } = useI18n();
  return (
    <m.div
      key="searching"
      className="card w-full max-w-sm text-center space-y-6"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="space-y-2">
        <div className="flex justify-center pb-2">
          <m.div
            className={`w-16 h-16 rounded-full border-4 border-t-transparent ${spinnerClass}`}
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          />
        </div>
        <p className="text-lg font-bold">{title}</p>
        <p className="text-fg/60 text-sm">{t.match.queuePosition(queuePosition)}</p>
        <p className="text-fg/60 text-xs">{hint ?? t.match.expires}</p>
      </div>
      <button onClick={onCancel} className="btn-ghost w-full text-sm">
        {t.common.cancel}
      </button>
    </m.div>
  );
}

interface OnlineMatchProps {
  match: MatchSocket;
  myName: string;
  /** Tailwind classes for the "your turn" pill */
  accentClass?: string;
  onExit?: () => void;
}

/** Board card shared by every online mode (playing + ended phases). */
export default function OnlineMatch({
  match,
  myName,
  accentClass = 'bg-primary/30 text-accent',
  onExit,
}: OnlineMatchProps) {
  const { t } = useI18n();
  const { phase, mySymbol, opponentName, opponentBot, placement, gameState, isMyTurn, rematchState, opponentLeft, eloChange } = match;
  const opponent = opponentBot ? t.ranked.botName(t.cpu.levels[opponentBot]) : opponentName || t.common.opponent;
  // No rematch with the CPU: the next placement game goes back to the queue, where a person may be waiting.
  const canRematch = !opponentLeft && !opponentBot;
  const labels = {
    X: mySymbol === 'X' ? `${myName} (X)` : `${opponent} (X)`,
    O: mySymbol === 'O' ? `${myName} (O)` : `${opponent} (O)`,
  };
  const ended = phase === 'ended';
  const leftMsg =
    opponentLeft === 'abandoned' ? t.match.abandoned :
    opponentLeft === 'left' ? t.match.left : '';

  return (
    <m.div
      key="game"
      className="card w-full max-w-sm space-y-5"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span
          className={`font-semibold px-3 py-1 rounded-full transition-colors truncate max-w-full ${
            isMyTurn ? accentClass : 'bg-fg/10 text-fg/60'
          }`}
        >
          {t.match.youAre(mySymbol ?? '')}{isMyTurn ? t.match.yourTurn : ''}
        </span>
        <span className="text-fg/60 truncate max-w-full">{t.common.vs} {opponent}</span>
      </div>

      {placement && (
        <div className="rounded-xl bg-yellow-500/15 px-3 py-2 text-center text-sm">
          <p className="font-semibold text-gold">{t.ranked.placementGame(placement.game, placement.total)}</p>
          {opponentBot && <p className="text-fg/70 text-xs mt-1">{t.ranked.vsBotNotice}</p>}
        </div>
      )}

      <GameStatus state={gameState} playerLabel={labels} />

      <Board state={gameState} onMove={match.move} disabled={!isMyTurn} />

      <AnimatePresence>
        {ended && (
          <m.div
            className="flex flex-col gap-3 text-center"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {leftMsg && <p className="text-fg/70 text-sm">{leftMsg}</p>}

            {eloChange && (
              <p className={`text-lg font-bold ${eloChange.delta >= 0 ? 'text-win' : 'text-loss'}`}>
                ELO: {eloChange.newElo} ({eloChange.delta >= 0 ? '+' : ''}{eloChange.delta})
              </p>
            )}
            {eloChange?.placement && (
              <p className="text-gold text-sm font-semibold">
                {eloChange.placement.played >= eloChange.placement.total
                  ? t.ranked.placementDone
                  : t.ranked.placementProgress(eloChange.placement.played, eloChange.placement.total)}
              </p>
            )}

            {canRematch && rematchState === 'idle' && (
              <button onClick={match.requestRematch} className="btn-primary w-full">
                {t.match.rematch}
              </button>
            )}
            {canRematch && rematchState === 'waiting' && (
              <p className="text-fg/60 text-sm animate-pulse py-3">
                {t.match.waitingRematch}
              </p>
            )}
            {canRematch && rematchState === 'opponent_wants' && (
              <>
                <p className="text-gold text-sm font-semibold">{t.match.opponentWantsRematch}</p>
                <button onClick={match.requestRematch} className="btn-primary w-full">
                  {t.match.acceptRematch}
                </button>
              </>
            )}
            {canRematch && (
              <p className="text-fg/60 text-xs">{t.match.rematchSwap}</p>
            )}
          </m.div>
        )}
      </AnimatePresence>

      <button onClick={onExit ?? match.leave} className="btn-ghost w-full text-sm">
        {ended ? t.common.back : t.match.giveUp}
      </button>
    </m.div>
  );
}
