import { Link } from 'react-router-dom';
import { useI18n, HTML_LANG } from '../i18n/I18nContext';
import { LANG_NAME } from './LanguageGate';

const link = 'underline-offset-4 hover:text-fg hover:underline';

export default function Footer() {
  const { t, lang, setLang } = useI18n();
  const other = lang === 'pt' ? 'en' : 'pt';

  return (
    <footer className="border-t border-fg/10 text-fg/60 text-xs">
      <nav aria-label={t.footer.label} className="max-w-4xl mx-auto px-4 py-4 flex flex-wrap justify-center gap-x-6 gap-y-2">
        <Link to="/privacidade" className={link}>{t.footer.privacy}</Link>
        <Link to="/excluir-dados" className={link}>{t.footer.deleteData}</Link>
        {/* Named in its own language, so whoever cannot read the current one still finds it. */}
        <button type="button" lang={HTML_LANG[other]} onClick={() => setLang(other)} className={link}>
          <span aria-hidden="true">🌐 </span>{LANG_NAME[other]}
        </button>
      </nav>
    </footer>
  );
}
