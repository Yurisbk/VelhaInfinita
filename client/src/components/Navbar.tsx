import { Link } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme';

function ThemeToggle() {
  const { t } = useI18n();
  const { theme, toggle } = useTheme();
  const label = theme === 'dark' ? t.nav.toLight : t.nav.toDark;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="shrink-0 w-9 h-9 flex items-center justify-center rounded-xl border border-fg/20 hover:bg-fg/10 transition-colors"
    >
      {theme === 'dark' ? (
        // Sun: switches to light
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        // Moon: switches to dark
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  );
}

export default function Navbar() {
  const { playerName } = usePlayer();
  const { t } = useI18n();

  return (
    <nav className="bg-card/80 backdrop-blur-sm border-b border-fg/10 sticky top-0 z-50">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
        {/* Smaller on phones so the logo, the nickname button and the theme toggle fit side by side at 360px. */}
        <Link
          to="/"
          className="text-fg font-black text-base sm:text-lg hover:text-accent transition-colors shrink-0"
        >
          ♾️ Velha Infinita
        </Link>

        <div className="flex items-center gap-2 min-w-0">
          {playerName ? (
            <Link to="/perfil" className="text-fg/60 text-sm hover:text-fg transition-colors truncate">
              {t.nav.hello} <span className="text-fg font-semibold">{playerName}</span>
            </Link>
          ) : (
            <Link to="/perfil" className="btn-ghost text-sm px-3 py-2 truncate">
              {t.nav.setNickname}
            </Link>
          )}
          <ThemeToggle />
        </div>
      </div>
    </nav>
  );
}
