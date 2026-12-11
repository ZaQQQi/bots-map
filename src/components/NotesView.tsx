import { Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { addSendActions, useNotes } from '../lib/confirmations';
import { isDesktop } from '../lib/desktop';
import { data, getNode } from '../lib/data';
import {
  NOTE_STATUS_LABELS,
  NOTE_TYPE_LABELS,
  compareNotes,
  isOpenNote,
  noteRecipientId,
  notesCountByStatus,
} from '../lib/journal';
import type { Note, NoteStatus, NoteType } from '../types';
import { ConfirmSyncPanel } from './ConfirmSyncPanel';
import { JournalHeader } from './JournalHeader';
import { NoteCard } from './NoteCard';

/** В основном списке подтверждённых нет: они в «Архиве замечаний» */
type StatusFilter = 'all' | 'open' | Exclude<NoteStatus, 'confirmed' | 'dismissed'>;
type TypeFilter = 'all' | NoteType;

const STATUS_CHIPS: [StatusFilter, string][] = [
  ['open', 'Открытые'],
  ['fixed', 'Исправлено, ждёт подтверждения'],
  ['new', 'Новые'],
  ['sent', 'Отправлено ботам'],
  ['in_progress', 'В работе'],
  ['rejected', 'Отклонено'],
  ['all', 'Все'],
];

const TYPE_CHIPS: [TypeFilter, string][] = [
  ['all', 'Все типы'],
  ['error', 'Ошибки'],
  ['suggestion', 'Предложения'],
  ['improvement', 'Улучшения'],
  ['risk', 'Риски'],
];

function parseStatus(v: string | null): StatusFilter {
  if (v === 'all' || v === 'open') return v;
  if (v && v in NOTE_STATUS_LABELS && v !== 'confirmed' && v !== 'dismissed') return v as StatusFilter;
  return 'open';
}

function parseType(v: string | null): TypeFilter {
  if (v && v in NOTE_TYPE_LABELS) return v as NoteType;
  return 'all';
}

function matchStatus(n: Note, f: StatusFilter): boolean {
  if (n.status === 'confirmed' || n.status === 'dismissed') return false;
  if (f === 'all') return true;
  if (f === 'open') return isOpenNote(n);
  return n.status === f;
}

export function NotesView() {
  const [params, setParams] = useSearchParams();
  const { notes, pendingNoteIds } = useNotes();
  const focusId = params.get('id');
  const status = focusId ? 'all' : parseStatus(params.get('status'));
  const type = parseType(params.get('type'));
  const botParam = params.get('bot') ?? 'all';
  const [sendAllOpen, setSendAllOpen] = useState(false);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  const bots = useMemo(() => data.nodes.filter((n) => n.type === 'bot'), []);

  function setParam(key: string, value: string, empty: string) {
    const next = new URLSearchParams(params);
    next.delete('id');
    if (value === empty) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  const filtered = useMemo(() => {
    return notes
      .filter((n) => {
        if (!matchStatus(n, status)) return false;
        if (type !== 'all' && n.type !== type) return false;
        if (botParam === 'general') return n.botId === null;
        if (botParam !== 'all') return n.botId === botParam;
        return true;
      })
      .sort(compareNotes);
  }, [notes, status, type, botParam]);

  useEffect(() => {
    if (!focusId) return;
    cardRefs.current[focusId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusId, notes]);

  // Ссылка на подтверждённое замечание ведёт в архив
  const focused = focusId ? notes.find((n) => n.id === focusId) : undefined;
  if (focused?.status === 'confirmed' || focused?.status === 'dismissed') {
    return <Navigate to={`/archive?id=${focused.id}`} replace />;
  }

  const desktop = isDesktop();
  const newNotes = useMemo(() => notes.filter((n) => n.status === 'new'), [notes]);

  const counts = notesCountByStatus(notes);
  const open = counts.new + counts.sent + counts.in_progress + counts.fixed;

  return (
    <>
      <JournalHeader
        title="Замечания"
        desc="Найденные ошибки по ботам и рутинам, предложения, улучшения и риски. Когда замечание исправлено, оно получает статус «Исправлено»: нажми «Подтверждаю», и оно уйдёт в «Архив замечаний». Если исправлять не нужно, нажми «Не исправлять» — оно тоже уйдёт в архив как «Отклонено»."
      >
        <div className="notes-summary">
          <div className="notes-summary__item">
            <strong>{open}</strong> открыто
          </div>
          <div className="notes-summary__item">
            <strong>{counts.fixed}</strong> ждут подтверждения
          </div>
          <div className="notes-summary__item">
            <strong>{counts.new}</strong> новых
          </div>
          <div className="notes-summary__item">
            <strong>{counts.sent}</strong> отправлено ботам
          </div>
          <div className="notes-summary__item">
            <strong>{counts.in_progress}</strong> в работе
          </div>
          {counts.rejected > 0 && (
            <div className="notes-summary__item">
              <strong>{counts.rejected}</strong> старых отклонений
            </div>
          )}
          <Link className="notes-summary__item notes-summary__archive" to="/archive">
            <strong>{counts.confirmed + counts.dismissed}</strong> в архиве →
          </Link>
        </div>
        <ConfirmSyncPanel />
      </JournalHeader>
      <div className="page-scroll">
        <div className="filters">
          {STATUS_CHIPS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip${status === id ? ' active' : ''}`}
              onClick={() => setParam('status', id, 'open')}
            >
              {label}
            </button>
          ))}
        </div>
        {desktop && newNotes.length > 0 && (
          <div className="send-all-bar">
            <button type="button" className="btn-send" onClick={() => setSendAllOpen(true)}>
              <Send size={14} />
              Отправить все новые ({newNotes.length})
            </button>
            <span className="muted">Все замечания со статусом «Новое» станут «Отправлено ботам».</span>
          </div>
        )}
        <div className="filters">
          {TYPE_CHIPS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip${type === id ? ' active' : ''}`}
              onClick={() => setParam('type', id, 'all')}
            >
              {label}
            </button>
          ))}
          <select
            className="filter-select"
            aria-label="Фильтр по боту"
            value={botParam}
            onChange={(e) => setParam('bot', e.target.value, 'all')}
          >
            <option value="all">Все боты</option>
            <option value="general">Общие (без бота)</option>
            {bots.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">По этим фильтрам замечаний нет.</div>
        ) : (
          <div className="notes-list">
            {filtered.map((n) => (
              <NoteCard
                key={n.id}
                ref={(el) => {
                  cardRefs.current[n.id] = el;
                }}
                note={n}
                pending={pendingNoteIds.has(n.id)}
                highlight={focusId === n.id}
              />
            ))}
          </div>
        )}
      </div>
      {sendAllOpen && <SendAllDialog notes={newNotes} onClose={() => setSendAllOpen(false)} />}
    </>
  );
}

/** Маленький диалог «Отправить все новые»: необязательный общий комментарий. */
function SendAllDialog({ notes, onClose }: { notes: Note[]; onClose: () => void }) {
  const [comment, setComment] = useState('');
  const notesWithProposals = notes.filter((note) => note.proposals && note.proposals.length > 0).length;
  const recipients = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of notes) {
      const id = noteRecipientId(n);
      m.set(id, (m.get(id) ?? 0) + 1);
    }
    return [...m.entries()].map(([id, count]) => `${getNode(id)?.title ?? id}: ${count}`);
  }, [notes]);

  function submit() {
    addSendActions(
      notes.map((n) => n.id),
      comment,
    );
    onClose();
  }

  return (
    <div className="pin-overlay" role="dialog" aria-modal="true" aria-label="Отправить все новые">
      <div className="pin-card send-all-dialog">
        <h2>Отправить все новые на исправление</h2>
        <p className="pin-card__lead">
          Замечаний со статусом «Новое»: <strong>{notes.length}</strong> ({notes.map((n) => n.id).join(', ')}).
          <br />
          Адресаты — {recipients.join(', ')}. Общие замечания уходят Начальнику.
        </p>
        {notesWithProposals > 0 && (
          <p className="note-card__hint">
            У {notesWithProposals} из {notes.length} выбранных замечаний есть варианты; боту уйдут все варианты,
            выбрать можно только на карточке замечания.
          </p>
        )}
        <label className="pin-field">
          <span>Общий комментарий для ботов (необязательно)</span>
          <textarea rows={3} maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
        <p className="note-card__hint">
          Статусы поменяются сразу, а в git попадут по кнопке «Сохранить в git» в панели сверху.
        </p>
        <div className="note-card__actions">
          <button type="button" className="btn-send btn-send--primary" onClick={submit} disabled={notes.length === 0}>
            <Send size={14} />
            Отправить все ({notes.length})
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
    </div>
  );
}
