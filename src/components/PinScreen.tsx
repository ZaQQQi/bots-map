import { Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { refreshPinStatus, setupPin, unlockPin, useSession } from '../lib/desktopSession';

const PIN_RE = /^\d{4,8}$/;

/** Экран входа десктоп-приложения: первый запуск — задать PIN, дальше — ввести PIN. */
export function PinScreen() {
  const { pin, busy } = useSession();
  const setup = pin ? !pin.configured : false;
  const [value, setValue] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [setup]);

  // обратный отсчёт паузы
  useEffect(() => {
    setWait(pin?.lockSeconds ?? 0);
  }, [pin?.lockSeconds]);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => {
      setWait((w) => w - 1);
      if (wait === 1) void refreshPinStatus();
    }, 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const paused = wait > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!PIN_RE.test(value)) {
      setError('PIN — от 4 до 8 цифр.');
      return;
    }
    if (setup && value !== repeat) {
      setError('PIN и повтор не совпадают.');
      return;
    }
    const err = setup ? await setupPin(value) : await unlockPin(value);
    setValue('');
    setRepeat('');
    if (err) setError(err);
  }

  const digits = (s: string) => s.replace(/\D/g, '').slice(0, 8);

  return (
    <div className="pin-screen">
      <form className="pin-card" onSubmit={(e) => void submit(e)}>
        <div className="pin-card__icon">{setup ? <ShieldCheck size={30} /> : <Lock size={30} />}</div>
        <h1>Карта ботов</h1>
        <p className="pin-card__lead">
          {setup
            ? 'Первый запуск. Придумай PIN из 4–8 цифр. Он понадобится при каждом запуске.'
            : 'Введи PIN, чтобы открыть приложение.'}
        </p>
        <label className="pin-field">
          <span>{setup ? 'Новый PIN' : 'PIN'}</span>
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            disabled={paused || busy === 'pin'}
            onChange={(e) => setValue(digits(e.target.value))}
          />
        </label>
        {setup && (
          <label className="pin-field">
            <span>Повтори PIN</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={repeat}
              disabled={busy === 'pin'}
              onChange={(e) => setRepeat(digits(e.target.value))}
            />
          </label>
        )}
        {paused && (
          <div className="pin-card__error" role="alert">
            Слишком много неверных попыток. Подожди {wait} с.
          </div>
        )}
        {!paused && error && (
          <div className="pin-card__error" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="btn-confirm pin-card__submit" disabled={paused || busy === 'pin' || !value}>
          {setup ? 'Задать PIN и войти' : 'Войти'}
        </button>
        {pin && !pin.projectOk && (
          <div className="pin-card__warn">
            Папка проекта не найдена{pin.projectError ? `: ${pin.projectError}` : ''}. Просмотр будет по встроенным
            данным, сохранение в git недоступно.
          </div>
        )}
        {!setup && (
          <p className="pin-card__hint">Забыл PIN? Закрой приложение и удали файл с хешем PIN (см. README, раздел «PIN»).</p>
        )}
      </form>
    </div>
  );
}
