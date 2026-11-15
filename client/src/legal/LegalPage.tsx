import { ReactNode, useEffect } from 'react';
import { CONTACT_EMAIL, PENDING } from './config';

export const linkClass = 'text-indigo-300 underline underline-offset-2 hover:text-white';

/** Readable document layout shared by /privacidade and /excluir-dados. */
export function LegalPage({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | Velha Infinita`;
    return () => { document.title = previous; };
  }, [title]);

  return (
    <article className="w-full max-w-2xl mx-auto px-4 py-10 text-white/75 leading-7">
      <h1 className="text-3xl font-black text-white">{title}</h1>
      <p className="text-white/50 text-sm mt-2">{subtitle}</p>
      {children}
    </article>
  );
}

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10 space-y-3">
      <h2 id={id} className="text-lg font-bold text-white">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc pl-5 space-y-2 marker:text-indigo-400">{children}</ul>;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="text-sm bg-white/10 rounded px-1.5 py-0.5 text-white/90">{children}</code>;
}

export function ContactEmail() {
  if (CONTACT_EMAIL === PENDING) return <strong className="text-amber-300">{PENDING}</strong>;
  return <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>{CONTACT_EMAIL}</a>;
}
