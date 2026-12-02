import { useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { data, getNode, getRoutine } from '../lib/data';
import { formatDateRu } from '../lib/dates';
import {
  NOTE_SEVERITY_LABELS,
  NOTE_STATUS_LABELS,
  NOTE_TYPE_LABELS,
  compareNotes,
  isOpenNote,
  notes,
  notesCountByStatus,
  reportForNote,
} from '../lib/journal';
import type { Note, NoteStatus, NoteType } from '../types';
import { JournalHeader } from './JournalHeader';
import { NodeAvatar } from './NodeAvatar';

type StatusFilter = 'all' | 'open' | NoteStatus;
type TypeFilter = 'all' | NoteType;

const STATUS_CHIPS: [StatusFilter, string][] = [
  ['open', 'Открытые'],
  ['new', 'Новые'],
  ['in_progress', 'В работе'],
  ['resolved', 'Решено'],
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
  if (v && v in NOTE_STATUS_LABELS) return v as NoteStatus;
  return 'open';
}

function parseType(v: string | null): TypeFilter {
  if (v && v in NOTE_TYPE_LABELS) return v as NoteType;
  return 'all';
}

function matchStatus(n: Note, f: StatusFilter): boolean {
  if (f === 'all') return true;
  if (f === 'open') return isOpenNote(n);
  return n.status === f;
}

export function NotesView() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { setPendingSelectNodeId, setHighlightRoutineId } = useApp();
  const focusId = params.get('id');
  const status = focusId ? 'all' : parseStatus(params.get('status'));
  const type = parseType(params.get('type'));
  const botParam = params.get('bot') ?? 'all';
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  const bots = useMemo(
    () => data.nodes.filter((n) => n.type === 'bot'),
    [],
  );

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
  }, [status, type, botParam]);

  useEffect(() => {
    if (!focusId) return;
    cardRefs.current[focusId]?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [focusId]);

  const counts = notesCountByStatus();
  const open = counts.new + counts.in_progress;

  function openBot(botId: string) {
    setPendingSelectNodeId(botId);
    navigate('/all');
  }

  function openRoutine(routineId: string) {
    setHighlightRoutineId(routineId);
    navigate('/routines');
  }

  return (
    <>
      <JournalHeader
        title="Замечания"
        desc="Найденные ошибки по ботам и рутинам, предложения, улучшения и риски. Новые записи добавляются при еженедельном обновлении."
      >
        <div className="notes-summary">
          <div className="notes-summary__item">
            <strong>{open}</strong> открыто
          </div>
          <div className="notes-summary__item">
            <strong>{counts.new}</strong> новых
          </div>
          <div className="notes-summary__item">
            <strong>{counts.in_progress}</strong> в работе
          </div>
          <div className="notes-summary__item">
            <strong>{counts.resolved}</strong> решено
          </div>
          <div className="notes-summary__item">
            <strong>{counts.rejected}</strong> отклонено
          </div>
        </div>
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
          <div className="empty-state">
            По этим фильтрам замечаний нет.
          </div>
        ) : (
          <div className="notes-list">
            {filtered.map((n) => {
              const bot = n.botId ? getNode(n.botId) : undefined;
              const routine = n.routineId ? getRoutine(n.routineId) : undefined;
              const rep = reportForNote(n.id);
              return (
                <article
                  key={n.id}
                  ref={(el) => {
                    cardRefs.current[n.id] = el;
                  }}
                  className={`note-card note-card--${n.severity}${
                    focusId === n.id ? ' highlight' : ''
                  }${isOpenNote(n) ? '' : ' note-card--closed'}`}
                >
                  <div className="note-card__badges">
                    <span className={`tag tag--type-${n.type}`}>
                      {NOTE_TYPE_LABELS[n.type]}
                    </span>
                    <span className={`tag tag--sev-${n.severity}`}>
                      Важность: {NOTE_SEVERITY_LABELS[n.severity].toLowerCase()}
                    </span>
                    <span className={`tag tag--status-${n.status}`}>
                      {NOTE_STATUS_LABELS[n.status]}
                    </span>
                    <span className="note-card__id">{n.id}</span>
                  </div>
                  <h3 className="note-card__title">{n.title}</h3>
                  <p className="note-card__text">{n.text}</p>
                  <div className="note-card__foot">
                    <div className="note-card__target">
                      {bot ? (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => openBot(bot.id)}
                        >
                          <NodeAvatar node={bot} size={20} />
                          {bot.title}
                        </button>
                      ) : (
                        <span className="muted">Общее замечание</span>
                      )}
                      {routine && (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => openRoutine(routine.id)}
                        >
                          Рутина: {routine.title}
                        </button>
                      )}
                    </div>
                    <div className="note-card__dates">
                      Записано {formatDateRu(n.date)}
                      {n.resolvedAt && (
                        <>
                          {' · '}
                          {n.status === 'rejected' ? 'отклонено' : 'решено'}{' '}
                          {formatDateRu(n.resolvedAt)}
                        </>
                      )}
                      {rep && (
                        <>
                          {' · '}
                          <Link to={`/reports/${rep.id}`}>
                            отчёт от {formatDateRu(rep.date)}
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
