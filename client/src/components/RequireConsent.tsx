import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';

/**
 * Online pages only mount after the privacy notice is accepted, so no socket opens and
 * no nickname or id leaves the browser before it (same rule as the app).
 */
export default function RequireConsent({ children }: { children: ReactNode }) {
  const { hasConsented } = usePlayer();
  const { pathname } = useLocation();
  if (hasConsented) return <>{children}</>;

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <section aria-labelledby="aceite-online" className="card w-full max-w-md space-y-5 text-center">
        <span className="text-4xl" aria-hidden="true">🔒</span>
        <h2 id="aceite-online" className="text-2xl font-black">Aceite o aviso para jogar online</h2>
        <p className="text-white/70 text-sm leading-6">
          Nas partidas online, seu apelido vai para o servidor e para o adversário, e a ranqueada guarda seu ELO. Por
          isso, antes, precisamos do seu aceite. Local e contra a CPU funcionam sem ele.
        </p>
        <div className="flex flex-col gap-3">
          <Link to="/perfil" state={{ from: pathname }} className="btn-primary">Ler o aviso e aceitar</Link>
          <Link to="/" className="btn-ghost">Voltar</Link>
        </div>
      </section>
    </div>
  );
}
