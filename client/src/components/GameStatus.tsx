import { m } from 'framer-motion';
import { GameState } from '../utils/gameLogic';
import { useI18n } from '../i18n/I18nContext';

interface GameStatusProps {
  state: GameState;
  playerLabel?: { X: string; O: string };
}

export default function GameStatus({
  state,
  playerLabel,
}: GameStatusProps) {
  const { t } = useI18n();
  const { winner, currentPlayer, fadingCell } = state;
  const labels = playerLabel ?? { X: t.board.playerX, O: t.board.playerO };

  const message = winner
    ? t.board.won(labels[winner])
    : t.board.turn(labels[currentPlayer]);
  const subMessage =
    !winner && fadingCell !== null
      ? t.board.fadingWarning
      : '';

  return (
    <div className="text-center space-y-1">
      {/* Entry animation only: the text must never wait on an exit animation,
          otherwise fast moves (or a background tab, where animation frames are
          paused) can leave a stale message on screen. */}
      <m.p
        key={message}
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        aria-live="polite"
        className={`text-lg sm:text-xl font-bold break-words ${
          winner ? 'text-gold' : 'text-fg'
        }`}
      >
        {message}
      </m.p>

      {/* Fixed-height line so the board does not jump when the warning appears */}
      <p className="min-h-[1.25rem] text-sm text-warn">
        {subMessage && <span className="animate-pulse">{subMessage}</span>}
      </p>
    </div>
  );
}
