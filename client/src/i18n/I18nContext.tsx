import { createContext, useCallback, useContext, useLayoutEffect, useState, ReactNode } from 'react';
import { pt, Messages } from './pt';
import { en } from './en';
import { LANG_KEY, readPref, writePref } from '../prefs';

export type Lang = 'pt' | 'en';

const MESSAGES: Record<Lang, Messages> = { pt, en };
export const HTML_LANG: Record<Lang, string> = { pt: 'pt-BR', en: 'en' };

interface I18nValue {
  lang: Lang;
  t: Messages;
  /** false on the first visit, until the language picker is answered. */
  chosen: boolean;
  setLang: (lang: Lang) => void;
}

// Without a provider (component tests) everything renders in Portuguese, the site's default language.
const I18nContext = createContext<I18nValue>({ lang: 'pt', t: pt, chosen: true, setLang: () => {} });

function readLang(): Lang | null {
  const v = readPref(LANG_KEY);
  return v === 'pt' || v === 'en' ? v : null;
}

/** What the first-visit picker suggests: Portuguese for Portuguese browsers, English for everyone else. */
export function suggestedLang(): Lang {
  return /^pt\b/i.test(navigator.language ?? '') ? 'pt' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [chosenLang, setChosenLang] = useState<Lang | null>(readLang);
  // Until the visitor picks, the page stays in Portuguese: crawlers (which never pick) index the Portuguese site.
  const lang = chosenLang ?? 'pt';
  const t = MESSAGES[lang];

  const setLang = useCallback((next: Lang) => {
    writePref(LANG_KEY, next);
    setChosenLang(next);
  }, []);

  // Layout effect: runs before the pages' own effects, so a page title (LegalPage) set afterwards wins.
  useLayoutEffect(() => {
    document.documentElement.lang = HTML_LANG[lang];
    document.title = t.meta.title;
  }, [lang, t]);

  return (
    <I18nContext.Provider value={{ lang, t, chosen: chosenLang !== null, setLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
