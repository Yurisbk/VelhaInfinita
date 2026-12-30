import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { m } from 'framer-motion';
import { usePlayer } from '../context/PlayerContext';
import { useI18n } from '../i18n/I18nContext';
import { Rich } from '../i18n/Rich';
import { api, PlayerStats } from '../services/api';

const modes = [
  {
    key: 'local',
    to: '/local',
    emoji: '👥',
    color: 'from-indigo-600 to-violet-600',
    glow: 'shadow-indigo-500/30',
  },
  {
    key: 'quick',
    to: '/partida-rapida',
    emoji: '⚡',
    color: 'from-emerald-600 to-teal-700',
    glow: 'shadow-emerald-500/30',
  },
  {
    key: 'ranked',
    to: '/ranqueado',
    emoji: '🏆',
    color: 'from-amber-600 to-orange-700',
    glow: 'shadow-amber-500/30',
  },
  {
    key: 'online',
    to: '/online',
    emoji: '🌐',
    color: 'from-cyan-600 to-blue-600',
    glow: 'shadow-cyan-500/30',
  },
  {
    key: 'cpu',
    to: '/cpu',
    emoji: '🤖',
    color: 'from-pink-600 to-rose-600',
    glow: 'shadow-pink-500/30',
  },
] as const;

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1 } },
};
const item = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0 },
};

const strong = (s: string) => <strong className="text-fg">{s}</strong>;

export default function Home() {
  const { playerName, playerId, hasConsented, mayHaveProfile, profileVersion } = usePlayer();
  const { t } = useI18n();
  const [stats, setStats] = useState<PlayerStats | null>(null);

  useEffect(() => {
    // Before consent the id stays on this device (same as the app); a fresh id has no ranked profile to look up.
    if (!hasConsented || !mayHaveProfile) { setStats(null); return; }
    let cancelled = false;
    api.getPlayer(playerId).then((p) => { if (!cancelled) setStats(p); });
    return () => { cancelled = true; };
  }, [playerId, hasConsented, mayHaveProfile, profileVersion]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-12">
      <m.div
        className="text-center mb-10"
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <h1 className="text-4xl sm:text-6xl font-black mb-4 bg-gradient-to-r from-indigo-400 to-pink-400 bg-clip-text text-transparent">
          ♾️ Velha Infinita
        </h1>
        <p className="text-fg/60 text-base sm:text-lg max-w-md mx-auto">
          <Rich text={t.home.tagline} tags={{ b: (s) => <span className="text-fg font-semibold">{s}</span> }} />
        </p>
        {playerName && (
          <p className="text-accent mt-4 font-semibold">
            {t.home.welcome(playerName)}
          </p>
        )}
      </m.div>

      <m.div
        variants={container}
        initial="hidden"
        animate="show"
        className="grid gap-4 w-full max-w-2xl grid-cols-1 sm:grid-cols-2"
      >
        {modes.map((mode, i) => (
          <m.div
            key={mode.to}
            variants={item}
            // Odd number of modes: the last card spans both columns instead of sitting alone
            className={modes.length % 2 === 1 && i === modes.length - 1 ? 'sm:col-span-2' : ''}
          >
            {/* Colored gradient in both themes, so the text stays white */}
            <Link
              to={mode.to}
              className={`flex flex-col items-center justify-center h-full card text-white bg-gradient-to-br ${mode.color} shadow-xl ${mode.glow} hover:scale-[1.03] transition-transform duration-200 text-center`}
            >
              <div className="text-5xl mb-3">{mode.emoji}</div>
              <h2 className="font-bold text-lg mb-1">{t.home.modes[mode.key].title}</h2>
              <p className="text-white/85 text-sm">{t.home.modes[mode.key].desc}</p>
            </Link>
          </m.div>
        ))}
      </m.div>

      {/* ELO Stats Bar */}
      <m.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="mt-8 card max-w-md w-full"
      >
        {stats ? (
          <Link to="/ranqueado" className="flex items-center justify-around text-center">
            <div>
              <p className="text-2xl font-black text-gold tabular-nums">{stats.elo}</p>
              <p className="text-fg/60 text-xs mt-1">{t.home.elo}</p>
            </div>
            <div className="w-px h-8 bg-fg/10" />
            {stats.placement ? (
              <div>
                <p className="text-2xl font-black tabular-nums">{stats.placement.played}/{stats.placement.total}</p>
                <p className="text-fg/60 text-xs mt-1">{t.ranked.placement}</p>
              </div>
            ) : (
              <div>
                <p className="text-2xl font-black tabular-nums">{stats.rank ? `#${stats.rank}` : '—'}</p>
                <p className="text-fg/60 text-xs mt-1">{t.home.rank}</p>
              </div>
            )}
            <div className="w-px h-8 bg-fg/10" />
            <div>
              <p className="text-2xl font-black text-win tabular-nums">{stats.rankedWins}</p>
              <p className="text-fg/60 text-xs mt-1">{t.home.wins}</p>
            </div>
            <div className="w-px h-8 bg-fg/10" />
            <div>
              <p className="text-2xl font-black text-loss tabular-nums">{stats.rankedLosses}</p>
              <p className="text-fg/60 text-xs mt-1">{t.home.losses}</p>
            </div>
          </Link>
        ) : (
          <p className="text-fg/60 text-sm text-center">
            <Rich
              text={t.home.rankedPrompt}
              tags={{ link: (s) => <Link to="/ranqueado" className="text-gold underline underline-offset-2">{s}</Link> }}
            />
          </p>
        )}
      </m.div>

      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="mt-6 card max-w-md w-full text-center text-fg/60 text-sm"
      >
        <p className="font-semibold text-fg mb-2">{t.home.howTitle}</p>
        <ol className="text-left space-y-1 list-decimal list-inside">
          {t.home.howSteps.map((step) => (
            <li key={step}>
              <Rich text={step} tags={{ b: strong, warn: (s) => <strong className="text-warn">{s}</strong> }} />
            </li>
          ))}
        </ol>
      </m.div>
    </div>
  );
}
