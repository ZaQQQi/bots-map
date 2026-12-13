import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { desktopInvoke, isDesktop } from '../lib/desktop';
import { isBackupInProgress } from './BackupManager';

export function CloseDialog() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const trayButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isDesktop()) return;
    let active = true;
    let unlisten: (() => void) | undefined;
    void listen('close-requested', () => {
      setError('');
      setBackupBusy(isBackupInProgress());
      setOpen(true);
    }).then((stop) => {
      if (active) unlisten = stop;
      else stop();
    });
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    trayButton.current?.focus();
    const timer = window.setInterval(() => setBackupBusy(isBackupInProgress()), 200);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        setError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!isDesktop() || !open) return null;

  const quit = async () => {
    setError('');
    try {
      await desktopInvoke('app_quit');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const hideToTray = async () => {
    setError('');
    try {
      await desktopInvoke('window_hide_to_tray');
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div
      className="pin-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setOpen(false);
          setError('');
        }
      }}
    >
      <section
        className="pin-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-dialog-title"
        aria-describedby="close-dialog-description"
      >
        <h2 id="close-dialog-title">Закрыть Карту ботов?</h2>
        <p id="close-dialog-description" className="pin-card__lead">
          В трее приложение продолжит работать, и резервные копии по расписанию будут создаваться.
        </p>
        {backupBusy && (
          <p className="pin-card__warn" role="status">
            Идёт резервное копирование — дождись окончания
          </p>
        )}
        {error && <div className="pin-card__error" role="alert">{error}</div>}
        <div className="note-card__actions">
          <button type="button" className="btn-confirm" disabled={backupBusy} onClick={() => void quit()}>
            Закрыть
          </button>
          <button ref={trayButton} type="button" className="btn-ghost" onClick={() => void hideToTray()}>
            Свернуть в трей
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setOpen(false);
              setError('');
            }}
          >
            Отмена
          </button>
        </div>
      </section>
    </div>
  );
}
