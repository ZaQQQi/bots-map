import { Save } from 'lucide-react';
import { useEffect } from 'react';
import { dismissUndo, undoGroupActions, useNotes } from '../lib/confirmations';
import { saveToGit, useSession } from '../lib/desktopSession';

/** После нажатия на 10 секунд (после отправки — на 30) появляется «Отменить»; после отправки ещё «Сохранить в git». */
export function UndoToast() {
  const { snapshot } = useNotes();
  const session = useSession();
  const a = snapshot.undoable;

  useEffect(() => {
    if (!a) return;
    const t = setTimeout(dismissUndo, a.action === 'send' || a.action === 'dismiss' || a.action === 'restore' ? 30000 : 10000);
    return () => clearTimeout(t);
  }, [a]);

  if (!a) return null;
  const group = snapshot.undoGroup.length > 0 ? snapshot.undoGroup : [a];
  const kind = a.action;
  const ids = group.map((x) => x.noteId).join(', ');
  const many = group.length > 1;
  const text =
    kind === 'confirm'
      ? `Замечание ${a.noteId} подтверждено и перенесено в «Архив замечаний».`
      : kind === 'send'
        ? many
          ? `Отправлено на исправление: ${group.length} замечаний (${ids}). В git ещё не сохранено.`
          : `Замечание ${a.noteId} отправлено на исправление. В git ещё не сохранено.`
        : kind === 'unsend'
          ? `Отправка замечания ${a.noteId} отменена, статус «Новое».`
          : kind === 'dismiss'
            ? `Замечание ${a.noteId} отклонено и перенесено в архив. В git ещё не сохранено.`
            : kind === 'restore'
              ? `Замечание ${a.noteId} возвращено, статус «Новое». В git ещё не сохранено.`
              : `Замечание ${a.noteId} возвращено в работу.`;
  const busy = session.busy !== null;

  return (
    <div className="undo-toast" role="status">
      <span>{text}</span>
      {(kind === 'send' || kind === 'dismiss' || kind === 'restore') && (
        <button type="button" className="undo-toast__save" disabled={busy} onClick={() => void saveToGit()}>
          <Save size={14} />
          {session.busy === 'save' ? 'Сохраняю…' : 'Сохранить в git'}
        </button>
      )}
      <button type="button" onClick={undoGroupActions} disabled={busy}>
        Отменить
      </button>
      <button type="button" className="undo-toast__close" aria-label="Закрыть" onClick={dismissUndo}>
        ×
      </button>
    </div>
  );
}
