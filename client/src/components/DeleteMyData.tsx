import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';
import { api } from '../services/api';
import { useI18n } from '../i18n/I18nContext';

/** "Excluir meus dados": confirm → DELETE on the server → only on success clear the cookies and go home. */
export default function DeleteMyData() {
  const { playerId, forgetPlayer, hasConsented, mayHaveProfile } = usePlayer();
  const navigate = useNavigate();
  const { t } = useI18n();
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
          className="btn w-full text-sm border border-red-400/40 text-danger hover:bg-red-500/10"
        >
          {t.deleteData.button}
        </button>
      ) : (
        <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 space-y-3">
          <p className="text-fg/80 text-sm">
            {t.deleteData.confirm}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="btn flex-1 text-sm bg-red-600 hover:bg-red-500 text-white"
            >
              {deleting ? t.deleteData.deleting : t.deleteData.yes}
            </button>
            <button type="button" onClick={handleCancel} disabled={deleting} autoFocus className="btn-ghost flex-1 text-sm">
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}
      {failed && (
        <p role="alert" className="text-danger text-sm text-center">
          {t.deleteData.failed}
        </p>
      )}
    </div>
  );
}
