import { ReactNode, useEffect } from 'react';
import { CONTACT_EMAIL, PENDING } from './config';
import { useI18n } from '../i18n/I18nContext';

export const linkClass = 'text-accent underline underline-offset-2 hover:text-fg';

/** Readable document layout shared by /privacidade and /excluir-dados. */
export function LegalPage({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const siteTitle = useI18n().t.meta.title;
  useEffect(() => {
    document.title = `${title} | Velha Infinita`;
    return () => { document.title = siteTitle; };
  }, [title, siteTitle]);

  return (
    <article className="w-full max-w-2xl mx-auto px-4 py-10 text-fg/75 leading-7">
      <h1 className="text-3xl font-black text-fg">{title}</h1>
      <p className="text-fg/60 text-sm mt-2">{subtitle}</p>
      {children}
    </article>
  );
}

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10 space-y-3">
      <h2 id={id} className="text-lg font-bold text-fg">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc pl-5 space-y-2 marker:text-indigo-400">{children}</ul>;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="text-sm bg-fg/10 rounded px-1.5 py-0.5 text-fg/90">{children}</code>;
}

/** A value the deploy has not defined yet, in the page's language. */
export function Pending() {
  return <strong className="text-warn">{useI18n().t.legal.pending}</strong>;
}

export function ContactEmail() {
  if (CONTACT_EMAIL === PENDING) return <Pending />;
  return <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>{CONTACT_EMAIL}</a>;
}
