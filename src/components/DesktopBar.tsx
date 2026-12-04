import { GitCommitHorizontal, Lock, RefreshCw, Save, Trash2, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useNotes } from '../lib/confirmations';
import {
  clearSessionMessage,
  discardPending,
  lockPin,
  refreshFromGit,
  saveToGit,
  useSession,
} from '../lib/desktopSession';
import { ChangePinDialog } from './ChangePinDialog';

/** Панель десктопа: несохранённые нажатия, «Сохранить в git», «Обновить», блокировка. */
export function DesktopBar() {
  const s = useSession();
  const { snapshot } = useNotes();
  const [pinDialog, setPinDialog] = useState(false);
  if (!s.desktop) return null;
  const pending = snapshot.actions.length;
  const busy = s.busy !== null;

  return (
    <div className="desktop-bar">
      <div className="desktop-bar__row">
        <span className="desktop-bar__mode">
          <GitCommitHorizontal size={15} />
          Десктоп
        </span>
        <span className={`desktop-bar__pending${pending ? ' desktop-bar__pending--some' : ''}`}>
          {pending ? `Не сохранено в git: ${pending}` : 'Все нажатия сохранены в git'}
        </span>
        <div className="desktop-bar__buttons">
          {pending > 0 && (
            <>
              <button type="button" className="btn-confirm" disabled={busy} onClick={() => void saveToGit()}>
                <Save size={14} />
                {s.busy === 'save' ? 'Сохраняю…' : 'Сохранить в git'}
              </button>
              <button type="button" className="btn-ghost" disabled={busy} onClick={discardPending}>
                <Trash2 size={14} />
                Отменить несохранённые
              </button>
            </>
          )}
          <button
            type="button"
            className="btn-ghost"
            disabled={busy || pending > 0}
            title={pending > 0 ? 'Сначала сохрани или отмени несохранённые нажатия' : 'git pull --ff-only и перечитать данные'}
            onClick={() => void refreshFromGit()}
          >
            <RefreshCw size={14} />
            {s.busy === 'refresh' ? 'Обновляю…' : 'Обновить'}
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => setPinDialog(true)}>
            <KeyRound size={14} />
            Сменить PIN
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => void lockPin()}>
            <Lock size={14} />
            Заблокировать
          </button>
        </div>
      </div>
      {s.pin && !s.pin.projectOk && (
        <div className="desktop-bar__msg desktop-bar__msg--error">
          Папка проекта не найдена{s.pin.projectError ? `: ${s.pin.projectError}` : ''}. Показаны встроенные данные.
        </div>
      )}
      {s.message && (
        <div className={`desktop-bar__msg desktop-bar__msg--${s.message.kind}`} role="status">
          <div>
            {s.message.text}
            {s.message.details.length > 0 && (
              <ul>
                {s.message.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="undo-toast__close" aria-label="Закрыть" onClick={clearSessionMessage}>
            ×
          </button>
        </div>
      )}
      {pinDialog && <ChangePinDialog onClose={() => setPinDialog(false)} />}
    </div>
  );
}
