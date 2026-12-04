import { useEffect } from 'react';
import { dismissUndo, undoAction, useNotes } from '../lib/confirmations';

/** После нажатия на 10 секунд появляется «Отменить» */
export function UndoToast() {
  const { snapshot } = useNotes();
  const a = snapshot.undoable;

  useEffect(() => {
    if (!a) return;
    const t = setTimeout(dismissUndo, 10000);
    return () => clearTimeout(t);
  }, [a]);

  if (!a) return null;
  const text =
    a.action === 'confirm'
      ? `Замечание ${a.noteId} подтверждено и перенесено в «Архив замечаний».`
      : `Замечание ${a.noteId} возвращено в работу.`;
  return (
    <div className="undo-toast" role="status">
      <span>{text}</span>
      <button type="button" onClick={() => undoAction(a.id)}>
        Отменить
      </button>
      <button type="button" className="undo-toast__close" aria-label="Закрыть" onClick={dismissUndo}>
        ×
      </button>
    </div>
  );
}
