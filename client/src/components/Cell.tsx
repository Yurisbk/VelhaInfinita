import { m } from 'framer-motion';
import { Cell as CellType } from '../utils/gameLogic';
import { useI18n } from '../i18n/I18nContext';

interface CellProps {
  value: CellType;
  index: number;
  isFading: boolean;
  isWinning: boolean;
  onClick: (index: number) => void;
  disabled: boolean;
}

// Colors come from the theme tokens in index.css (--piece-x, --piece-o, --warn, --gold).
const glow = (rgb: string) => `0 0 18px rgb(${rgb} / var(--glow-inner)), 0 0 40px rgb(${rgb} / var(--glow-outer))`;

const PIECE = {
  X: {
    text: 'rgb(var(--piece-x))',
    glow: glow('var(--piece-x)'),
    border: 'rgb(var(--piece-x) / 0.45)',
    bg: 'rgb(var(--piece-x) / 0.07)',
  },
  O: {
    text: 'rgb(var(--piece-o))',
    glow: glow('var(--piece-o)'),
    border: 'rgb(var(--piece-o) / 0.45)',
    bg: 'rgb(var(--piece-o) / 0.07)',
  },
} as const;

const FADING = 'rgb(var(--warn))';
const FADING_GLOW =
  '0 0 22px rgb(var(--warn) / var(--glow-inner)), 0 0 50px rgb(var(--warn) / var(--glow-outer))';

export default function Cell({
  value,
  index,
  isFading,
  isWinning,
  onClick,
  disabled,
}: CellProps) {
  const { t } = useI18n();
  const isEmpty = value === null;
  const cfg = value ? PIECE[value] : null;
  const canPlay = isEmpty && !disabled;

  const cellBg = isWinning
    ? 'rgb(var(--gold) / 0.12)'
    : cfg
      ? isFading ? 'rgb(var(--warn) / 0.10)' : cfg.bg
      : 'transparent';

  // Empty cells take the border from their classes (hover included); occupied ones from the piece.
  const cellBorder = isWinning
    ? 'rgb(var(--gold))'
    : isFading
      ? FADING
      : cfg?.border;

  return (
    <m.button
      className={`relative aspect-square flex items-center justify-center rounded-2xl cursor-pointer select-none transition-colors duration-200 border-2 focus:outline-none overflow-hidden ${
        cellBorder ? '' : `border-fg/10 ${canPlay ? 'hover:border-fg/30' : ''}`
      }`}
      style={{
        background: cellBg,
        borderColor: cellBorder,
        borderStyle: isFading && !isWinning ? 'dashed' : 'solid',
        boxShadow: isWinning
          ? '0 0 20px rgb(var(--gold) / 0.5)'
          : isFading && value
            ? FADING_GLOW
            : 'none',
      }}
      onClick={() => onClick(index)}
      disabled={disabled || !isEmpty}
      whileHover={canPlay ? { scale: 1.06 } : {}}
      whileTap={canPlay ? { scale: 0.94 } : {}}
      aria-label={t.board.cell(index + 1, value)}
    >
      {value && (
        <m.span
          // key forces re-mount on piece placement and on fading state change,
          // ensuring the entry animation always runs (fixes mobile O visibility)
          key={`${index}-${value}-${String(isFading)}`}
          initial={{ scale: 0, rotate: -15 }}
          animate={
            isFading
              ? {
                  scale: [1, 1.08, 1, 1.06, 1],
                  rotate: 0,
                  transition: { duration: 1.2, repeat: Infinity, ease: 'easeInOut' },
                }
              : {
                  scale: 1,
                  rotate: 0,
                  transition: { type: 'spring', stiffness: 300, damping: 20 },
                }
          }
          className="font-black leading-none select-none"
          style={{
            fontSize: 'clamp(1.8rem, 8vw, 2.6rem)',
            color: isFading ? FADING : cfg!.text,
            textShadow: isFading ? FADING_GLOW : cfg!.glow,
            filter: isFading ? 'brightness(1.2)' : 'brightness(1)',
            transition: 'color 0.25s, text-shadow 0.25s',
          }}
        >
          {value}
        </m.span>
      )}

      {isFading && value && (
        <m.span
          className="absolute text-[10px] font-bold tracking-wide"
          style={{ color: FADING, bottom: 4, right: 6, opacity: 0.85 }}
          animate={{ opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 1, repeat: Infinity }}
        >
          {t.board.fading}
        </m.span>
      )}
    </m.button>
  );
}
