import { useState, FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import { usePlayer } from '../context/PlayerContext';
import DeleteMyData from '../components/DeleteMyData';
import { useI18n } from '../i18n/I18nContext';

const linkClass = 'text-accent underline underline-offset-2 hover:text-fg';

export default function Perfil() {
  const { playerName, hasConsented, setPlayerName, giveConsent } = usePlayer();
  const { t } = useI18n();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: unknown } | null)?.from;
  const [nameInput, setNameInput] = useState(playerName);
  const [showLGPD, setShowLGPD] = useState(!hasConsented);
  const [saved, setSaved] = useState(false);

  function handleConsent(e: FormEvent) {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    giveConsent(trimmed);
    setShowLGPD(false);
    // Back to the online page that sent the player here; only internal paths ("//host" and "/\host" are external).
    navigate(typeof from === 'string' && /^\/(?![/\\])/.test(from) ? from : '/');
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setPlayerName(trimmed);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <AnimatePresence mode="wait">
        {showLGPD ? (
          <m.div
            key="lgpd"
            className="card w-full max-w-lg space-y-6"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <div className="text-center">
              <span className="text-4xl">♾️</span>
              <h1 className="text-2xl font-black mt-2">{t.profile.welcome}</h1>
              <p className="text-fg/60 text-sm mt-1">{t.profile.chooseName}</p>
            </div>

            <form onSubmit={handleConsent} className="space-y-4">
              <div>
                <label htmlFor="apelido" className="block text-sm text-fg/60 mb-1">{t.profile.nickname}</label>
                <input
                  id="apelido"
                  type="text"
                  className="input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={t.profile.nicknamePlaceholder}
                  maxLength={20}
                  autoFocus
                  required
                />
              </div>

              <div className="bg-fg/5 border border-fg/10 rounded-2xl p-4 space-y-3 text-sm text-fg/70">
                <p className="font-semibold text-fg/90 flex items-center gap-2">
                  <span aria-hidden="true">🔒</span> {t.profile.noticeTitle}
                </p>
                <ul className="list-disc list-inside space-y-1 text-fg/60">
                  {t.profile.notice.map((item) => (
                    <li key={item.label}><strong className="text-fg/80">{item.label}</strong> {item.text}</li>
                  ))}
                </ul>
                <p className="text-fg/60 text-xs">{t.profile.noticeFootnote}</p>
                <p className="text-xs flex flex-wrap gap-x-4 gap-y-1">
                  <Link to="/privacidade" className={linkClass}>{t.footer.privacy}</Link>
                  <Link to="/excluir-dados" className={linkClass}>{t.footer.deleteData}</Link>
                </p>
              </div>

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={!nameInput.trim()}
              >
                {t.profile.accept}
              </button>
            </form>
          </m.div>
        ) : (
          <m.div
            key="perfil"
            className="card w-full max-w-md space-y-6"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <h1 className="text-2xl font-black text-center">{t.profile.title}</h1>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="apelido" className="block text-sm text-fg/60 mb-1">{t.profile.nickname}</label>
                <input
                  id="apelido"
                  type="text"
                  className="input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={t.profile.nickname}
                  maxLength={20}
                  required
                />
              </div>

              <AnimatePresence>
                {saved && (
                  <m.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-win text-sm text-center"
                  >
                    {t.profile.saved}
                  </m.p>
                )}
              </AnimatePresence>

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={!nameInput.trim() || nameInput.trim() === playerName}
              >
                {t.profile.save}
              </button>
            </form>

            <section aria-labelledby="seus-dados" className="bg-fg/5 border border-fg/10 rounded-2xl p-4 text-xs text-fg/60 space-y-3">
              <h2 id="seus-dados" className="font-semibold text-fg/70">{t.profile.yourData}</h2>
              <p>
                {t.profile.yourDataText}{' '}
                <Link to="/privacidade" className={linkClass}>{t.footer.privacy}</Link>
              </p>
              <DeleteMyData />
            </section>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
