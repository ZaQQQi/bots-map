import { useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useNotes } from '../lib/confirmations';
import { data } from '../lib/data';
import { formatDateRu } from '../lib/dates';
import { NOTE_SEVERITY_LABELS } from '../lib/journal';
import type { NoteSeverity, NoteType } from '../types';
import { ConfirmSyncPanel } from './ConfirmSyncPanel';
import { JournalHeader } from './JournalHeader';
import { NoteCard } from './NoteCard';

type TypeFilter = 'all' | NoteType;
type PeriodFilter = 'all' | '7' | '30' | 'month';

const TYPE_CHIPS: [TypeFilter, string][] = [
  ['all', 'Все типы'],
  ['error', 'Ошибки'],
  ['suggestion', 'Предложения'],
  ['improvement', 'Улучшения'],
  ['risk', 'Риски'],
];

const PERIODS: [PeriodFilter, string][] = [
  ['all', 'За всё время'],
  ['7', 'Последние 7 дней'],
  ['30', 'Последние 30 дней'],
  ['month', 'Этот месяц'],
];

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function isoDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function periodFrom(p: PeriodFilter): string | null {
  const now = new Date();
  if (p === 'all') return null;
  if (p === 'month') return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const d = new Date(now);
  d.setDate(d.getDate() - Number(p));
  return isoDate(d);
}

export function ArchiveView() {
  const [params, setParams] = useSearchParams();
  const { notes, pendingNoteIds } = useNotes();
  const focusId = params.get('id');
  const type = (TYPE_CHIPS.some(([id]) => id === params.get('type')) ? params.get('type') : 'all') as TypeFilter;
  const sev = (params.get('severity') ?? 'all') as 'all' | NoteSeverity;
  const botParam = params.get('bot') ?? 'all';
  const period = (PERIODS.some(([id]) => id === params.get('period')) ? params.get('period') : 'all') as PeriodFilter;
  const q = params.get('q') ?? '';
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  const bots = useMemo(() => data.nodes.filter((n) => n.type === 'bot'), []);
  const archived = useMemo(() => notes.filter((n) => n.status === 'confirmed'), [notes]);

  function setParam(key: string, value: string, empty: string) {
    const next = new URLSearchParams(params);
    next.delete('id');
    if (value === empty) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  const filtered = useMemo(() => {
    const from = periodFrom(period);
    const needle = q.trim().toLowerCase();
    return archived
      .filter((n) => {
        if (type !== 'all' && n.type !== type) return false;
        if (sev !== 'all' && n.severity !== sev) return false;
        if (botParam === 'general' && n.botId !== null) return false;
        if (botParam !== 'all' && botParam !== 'general' && n.botId !== botParam) return false;
        if (from && (n.confirmedAt ?? '') < from) return false;
        if (needle && !`${n.title} ${n.text} ${n.fixNote ?? ''}`.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort(
        (a, b) =>
          (b.confirmedAt ?? '').localeCompare(a.confirmedAt ?? '') || b.id.localeCompare(a.id),
      );
  }, [archived, type, sev, botParam, period, q]);

  useEffect(() => {
    if (!focusId) return;
    cardRefs.current[focusId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusId, notes]);

  const last = archived.reduce<string | null>(
    (m, n) => (n.confirmedAt && (!m || n.confirmedAt > m) ? n.confirmedAt : m),
    null,
  );

  return (
    <>
      <JournalHeader
        title="Архив замечаний"
        desc="Замечания, которые Di подтвердил как исправленные. В основном списке и в счётчиках открытых их нет. Если что-то снова сломалось, замечание можно вернуть в работу."
      >
        <div className="notes-summary">
          <div className="notes-summary__item">
            <strong>{archived.length}</strong> в архиве
          </div>
          <div className="notes-summary__item">
            {last ? <>последнее подтверждение: {formatDateRu(last)}</> : <>подтверждённых пока нет</>}
          </div>
          <Link className="notes-summary__item notes-summary__archive" to="/notes">
            ← к открытым замечаниям
          </Link>
        </div>
        <ConfirmSyncPanel />
      </JournalHeader>
      <div className="page-scroll">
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
          <input
            className="filter-search"
            type="search"
            aria-label="Поиск по архиву"
            placeholder="Поиск по тексту…"
            value={q}
            onChange={(e) => setParam('q', e.target.value, '')}
          />
        </div>
        <div className="filters">
          <select
            className="filter-select filter-select--left"
            aria-label="Период подтверждения"
            value={period}
            onChange={(e) => setParam('period', e.target.value, 'all')}
          >
            {PERIODS.map(([id, label]) => (
              <option key={id} value={id}>
                Подтверждено: {label.toLowerCase()}
              </option>
            ))}
          </select>
          <select
            className="filter-select filter-select--left"
            aria-label="Фильтр по важности"
            value={sev}
            onChange={(e) => setParam('severity', e.target.value, 'all')}
          >
            <option value="all">Любая важность</option>
            {(Object.keys(NOTE_SEVERITY_LABELS) as NoteSeverity[]).map((k) => (
              <option key={k} value={k}>
                Важность: {NOTE_SEVERITY_LABELS[k].toLowerCase()}
              </option>
            ))}
          </select>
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
            {archived.length === 0
              ? 'В архиве пока пусто. Когда замечание станет «Исправлено», нажми «Подтверждаю» в разделе «Замечания».'
              : 'По этим фильтрам в архиве ничего нет.'}
          </div>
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
                inArchive
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
