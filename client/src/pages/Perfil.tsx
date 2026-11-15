import { useState, FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import { usePlayer } from '../context/PlayerContext';
import DeleteMyData from '../components/DeleteMyData';

export default function Perfil() {
  const { playerName, hasConsented, setPlayerName, giveConsent } = usePlayer();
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
              <h1 className="text-2xl font-black mt-2">Bem-vindo à Velha Infinita!</h1>
              <p className="text-white/60 text-sm mt-1">Antes de jogar, escolha como quer ser chamado.</p>
            </div>

            <form onSubmit={handleConsent} className="space-y-4">
              <div>
                <label htmlFor="apelido" className="block text-sm text-white/60 mb-1">Seu apelido</label>
                <input
                  id="apelido"
                  type="text"
                  className="input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Como quer ser chamado?"
                  maxLength={20}
                  autoFocus
                  required
                />
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3 text-sm text-white/70">
                <p className="font-semibold text-white/90 flex items-center gap-2">
                  <span aria-hidden="true">🔒</span> Aviso de privacidade (LGPD)
                </p>
                <ul className="list-disc list-inside space-y-1 text-white/60">
                  <li><strong className="text-white/80">Cookies deste navegador (1 ano):</strong> criados quando você aceita: um identificador aleatório, seu apelido e o registro deste aceite.</li>
                  <li><strong className="text-white/80">Servidor do jogo, depois do aceite:</strong> recebe o apelido quando você joga online e guarda identificador, apelido, ELO e vitórias/derrotas se você jogar a ranqueada. As partidas online são registradas sem nome.</li>
                  <li><strong className="text-white/80">Mesmo sem o aceite:</strong> o servidor estima país, região e cidade pelo IP para estatística de acesso e guarda só o IP anonimizado, em memória; o IP completo não é guardado. O IP também é usado por cerca de 1 minuto contra abuso, e os resultados de partidas locais e contra a CPU vão sem nome, só para estatística.</li>
                </ul>
                <p className="text-white/50 text-xs">
                  O site não tem anúncios nem cookies de terceiros, e seus dados não são compartilhados com terceiros:
                  só os provedores que hospedam o site e o servidor os processam.
                  Bases legais (LGPD): consentimento (Art. 7º, I) para apelido, identificador, partidas online e ranking;
                  legítimo interesse (Art. 7º, IX) para estatística de acesso, segurança e funcionamento do servidor.
                </p>
                <p className="text-xs flex flex-wrap gap-x-4 gap-y-1">
                  <Link to="/privacidade" className="text-indigo-300 underline underline-offset-2 hover:text-white">Política de privacidade</Link>
                  <Link to="/excluir-dados" className="text-indigo-300 underline underline-offset-2 hover:text-white">Excluir meus dados</Link>
                </p>
              </div>

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={!nameInput.trim()}
              >
                Aceitar e Jogar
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
            <h1 className="text-2xl font-black text-center">Meu Perfil</h1>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="apelido" className="block text-sm text-white/60 mb-1">Seu apelido</label>
                <input
                  id="apelido"
                  type="text"
                  className="input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Seu apelido"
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
                    className="text-green-400 text-sm text-center"
                  >
                    Salvo com sucesso!
                  </m.p>
                )}
              </AnimatePresence>

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={!nameInput.trim() || nameInput.trim() === playerName}
              >
                Salvar
              </button>
            </form>

            <section aria-labelledby="seus-dados" className="bg-white/5 border border-white/10 rounded-2xl p-4 text-xs text-white/50 space-y-3">
              <h2 id="seus-dados" className="font-semibold text-white/70">Seus dados</h2>
              <p>
                Seu identificador aleatório, o apelido e o aceite ficam em cookies deste navegador (1 ano). Se você jogou a
                ranqueada, o servidor guarda apelido, ELO e vitórias/derrotas.{' '}
                <Link to="/privacidade" className="text-indigo-300 underline underline-offset-2 hover:text-white">Política de privacidade</Link>
              </p>
              <DeleteMyData />
            </section>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
