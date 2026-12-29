import { ReactNode, useEffect, useRef } from 'react';
import { HTML_LANG, Lang, suggestedLang, useI18n } from '../i18n/I18nContext';

export const LANG_NAME: Record<Lang, string> = { pt: 'Português', en: 'English' };

/**
 * First visit: the visitor picks the language before using the site. The page behind stays rendered (in
 * Portuguese, which is what crawlers see) but inert, so neither focus nor clicks reach it until the choice.
 */
export default function LanguageGate({ children }: { children: ReactNode }) {
  const { chosen, setLang } = useI18n();
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pageRef.current?.toggleAttribute('inert', !chosen);
  }, [chosen]);

  const first = suggestedLang();
  const options: Lang[] = first === 'pt' ? ['pt', 'en'] : ['en', 'pt'];

  return (
    <>
      <div ref={pageRef}>{children}</div>
      {!chosen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-page/80 backdrop-blur-sm px-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="escolha-idioma"
            className="card w-full max-w-sm text-center space-y-6"
          >
            <span className="text-4xl" aria-hidden="true">♾️</span>
            <h2 id="escolha-idioma" className="text-xl font-black">
              <span lang="pt-BR" className="block">Escolha o idioma</span>
              <span lang="en" className="block text-fg/60 text-base font-semibold mt-1">Choose your language</span>
            </h2>
            <div className="flex flex-col gap-3">
              {options.map((l, i) => (
                <button
                  key={l}
                  type="button"
                  lang={HTML_LANG[l]}
                  autoFocus={i === 0}
                  onClick={() => setLang(l)}
                  className={i === 0 ? 'btn-primary' : 'btn-ghost'}
                >
                  {LANG_NAME[l]}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
