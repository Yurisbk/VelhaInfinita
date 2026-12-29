import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';
import { useI18n } from '../i18n/I18nContext';

/**
 * Online pages only mount after the privacy notice is accepted, so no socket opens and
 * no nickname or id leaves the browser before it (same rule as the app).
 */
export default function RequireConsent({ children }: { children: ReactNode }) {
  const { hasConsented } = usePlayer();
  const { pathname } = useLocation();
  const { t } = useI18n();
  if (hasConsented) return <>{children}</>;

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <section aria-labelledby="aceite-online" className="card w-full max-w-md space-y-5 text-center">
        <span className="text-4xl" aria-hidden="true">🔒</span>
        <h2 id="aceite-online" className="text-2xl font-black">{t.consentGate.title}</h2>
        <p className="text-fg/70 text-sm leading-6">{t.consentGate.body}</p>
        <div className="flex flex-col gap-3">
          <Link to="/perfil" state={{ from: pathname }} className="btn-primary">{t.consentGate.read}</Link>
          <Link to="/" className="btn-ghost">{t.consentGate.back}</Link>
        </div>
      </section>
    </div>
  );
}
