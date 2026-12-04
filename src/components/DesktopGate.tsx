import { useEffect, useState, type ReactNode } from 'react';
import { loadDesktopData } from '../lib/boot';
import { useSession } from '../lib/desktopSession';

/** После ввода PIN один раз читает данные с диска и только потом показывает приложение. */
export function DesktopGate({ children }: { children: ReactNode }) {
  const s = useSession();
  const unlocked = !!s.pin?.unlocked;
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!unlocked) {
      setLoaded(false);
      return;
    }
    let alive = true;
    void loadDesktopData().then((err) => {
      if (!alive) return;
      setError(err);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [unlocked, tick]);

  if (!loaded) {
    return (
      <div className="pin-screen">
        <div className="pin-card">
          <p className="pin-card__lead">Читаю данные с диска…</p>
        </div>
      </div>
    );
  }
  return (
    <>
      {error && (
        <div className="desktop-data-error" role="alert">
          Не удалось прочитать данные с диска: {error}. Показаны встроенные данные.{' '}
          <button type="button" className="btn-ghost" onClick={() => setTick((t) => t + 1)}>
            Повторить
          </button>
        </div>
      )}
      {children}
    </>
  );
}
