import { useState, type FormEvent } from 'react';
import { changePin } from '../lib/desktopSession';

const PIN_RE = /^\d{4,8}$/;

export function ChangePinDialog({ onClose }: { onClose: () => void }) {
  const [oldPin, setOldPin] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const digits = (s: string) => s.replace(/\D/g, '').slice(0, 8);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!PIN_RE.test(next)) return setError('Новый PIN — от 4 до 8 цифр.');
    if (next !== repeat) return setError('Новый PIN и повтор не совпадают.');
    const err = await changePin(oldPin, next);
    if (err) setError(err);
    else setDone(true);
  }

  return (
    <div className="pin-overlay" role="dialog" aria-modal="true" aria-label="Сменить PIN">
      <form className="pin-card" onSubmit={(e) => void submit(e)}>
        <h2>Сменить PIN</h2>
        {done ? (
          <>
            <p className="pin-card__lead">PIN изменён.</p>
            <button type="button" className="btn-confirm pin-card__submit" onClick={onClose}>
              Закрыть
            </button>
          </>
        ) : (
          <>
            <label className="pin-field">
              <span>Текущий PIN</span>
              <input type="password" inputMode="numeric" autoComplete="off" value={oldPin} onChange={(e) => setOldPin(digits(e.target.value))} />
            </label>
            <label className="pin-field">
              <span>Новый PIN (4–8 цифр)</span>
              <input type="password" inputMode="numeric" autoComplete="off" value={next} onChange={(e) => setNext(digits(e.target.value))} />
            </label>
            <label className="pin-field">
              <span>Повтори новый PIN</span>
              <input type="password" inputMode="numeric" autoComplete="off" value={repeat} onChange={(e) => setRepeat(digits(e.target.value))} />
            </label>
            {error && <div className="pin-card__error">{error}</div>}
            <div className="note-card__actions">
              <button type="submit" className="btn-confirm">
                Сохранить PIN
              </button>
              <button type="button" className="btn-ghost" onClick={onClose}>
                Отмена
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
