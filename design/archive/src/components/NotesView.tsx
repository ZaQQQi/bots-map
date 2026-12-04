import { useEffect, useMemo, useRef } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useNotes } from '../lib/confirmations';
import { data } from '../lib/data';
import {
  NOTE_STATUS_LABELS,
  NOTE_TYPE_LABELS,
  compareNotes,
  isOpenNote,
  notesCountByStatus,
} from '../lib/journal';
import type { Note, NoteStatus, NoteType } from '../types';
import { ConfirmSyncPanel } from './ConfirmSyncPanel';
import { JournalHeader } from './JournalHeader';
import { NoteCard } from './NoteCard';

/** В основном списке подтверждённых нет: они в «Архиве замечаний» */
type StatusFilter = 'all' | 'open' | Exclude<NoteStatus, 'confirmed'>;
type TypeFilter = 'all' | NoteType;

const STATUS_CHIPS: [StatusFilter, string][] = [
  ['open', 'Открытые'],
  ['fixed', 'Исправлено, ждёт подтверждения'],
  ['new', 'Новые'],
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
  if (v && v in NOTE_STATUS_LABELS && v !== 'confirmed') return v as StatusFilter;
  return 'open';
}

function parseType(v: string | null): TypeFilter {
  if (v && v in NOTE_TYPE_LABELS) return v as NoteType;
  return 'all';
}

function matchStatus(n: Note, f: StatusFilter): boolean {
  if (n.status === 'confirmed') return false;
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
  if (focused?.status === 'confirmed') {
    return <Navigate to={`/archive?id=${focused.id}`} replace />;
  }

  const counts = notesCountByStatus(notes);
  const open = counts.new + counts.in_progress + counts.fixed;

  return (
    <>
      <JournalHeader
        title="Замечания"
        desc="Найденные ошибки по ботам и рутинам, предложения, улучшения и риски. Когда замечание исправлено, оно получает статус «Исправлено»: нажми «Подтверждаю», и оно уйдёт в «Архив замечаний»."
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
            <strong>{counts.in_progress}</strong> в работе
          </div>
          <div className="notes-summary__item">
            <strong>{counts.rejected}</strong> отклонено
          </div>
          <Link className="notes-summary__item notes-summary__archive" to="/archive">
            <strong>{counts.confirmed}</strong> в архиве →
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
    </>
  );
}
