import { AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { notesCountByStatus } from '../lib/journal';

/** Кликабельный счётчик открытых замечаний (как счётчики рутин) */
export function OpenNotesCounter() {
  const navigate = useNavigate();
  const c = notesCountByStatus();
  const open = c.new + c.in_progress;
  return (
    <button
      type="button"
      className="counter-card counter-card--btn counter-card--notes"
      aria-label={`${open} открытых замечаний, перейти к списку`}
      onClick={() => navigate('/notes?status=open')}
    >
      <div className="value">
        {open}
        {c.new > 0 && <AlertCircle size={16} className="counter-card__alert" />}
      </div>
      <div className="label">Замечаний открыто</div>
      <div className="sub">
        новых {c.new} · в работе {c.in_progress}
      </div>
      <span className="counter-hint">Нажми, чтобы открыть список</span>
    </button>
  );
}
