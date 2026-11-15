import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';
import { api } from '../services/api';

/** "Excluir meus dados": confirm → DELETE on the server → only on success clear the cookies and go home. */
export default function DeleteMyData() {
  const { playerId, forgetPlayer, hasConsented, mayHaveProfile } = usePlayer();
  const navigate = useNavigate();
  const [step, setStep] = useState<'idle' | 'confirm' | 'deleting'>('idle');
  const [failed, setFailed] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const deleting = step === 'deleting';

  async function handleDelete() {
    setStep('deleting');
    setFailed(false);
    // No consent and no id cookie: the id never left this browser (C4), so there is nothing to delete on the server.
    if ((!hasConsented && !mayHaveProfile) || await api.deletePlayer(playerId)) {
      forgetPlayer();
      navigate('/');
      return;
    }
    setStep('confirm');
    setFailed(true);
  }

  function handleCancel() {
    setStep('idle');
    setFailed(false);
    // The trigger comes back on the next render; keep keyboard focus on it.
    setTimeout(() => triggerRef.current?.focus());
  }

  return (
    <div className="space-y-3">
      {step === 'idle' ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setStep('confirm')}
          className="btn w-full text-sm border border-red-400/40 text-red-300 hover:bg-red-500/10"
        >
          Excluir meus dados
        </button>
      ) : (
        <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 space-y-3">
          <p className="text-white/80 text-sm">
            Apagar do servidor seu apelido, ELO e vitórias/derrotas, e os cookies deste navegador? Não dá para desfazer.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="btn flex-1 text-sm bg-red-600 hover:bg-red-500 text-white"
            >
              {deleting ? 'Excluindo…' : 'Sim, excluir'}
            </button>
            <button type="button" onClick={handleCancel} disabled={deleting} autoFocus className="btn-ghost flex-1 text-sm">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {failed && (
        <p role="alert" className="text-red-300 text-sm text-center">
          Não foi possível excluir agora. Tente de novo.
        </p>
      )}
    </div>
  );
}
