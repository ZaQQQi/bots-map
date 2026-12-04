import { useEffect, useMemo, useRef, useState } from 'react';
import { data, getNode } from '../lib/data';
import { useApp } from '../context/AppContext';
import type { Routine, RoutineStatus } from '../types';

type StatusFilter = 'all' | RoutineStatus;

function triggerLabel(t: Routine['trigger']): string {
  if (t === 'cron') return 'cron';
  if (t === 'webhook') return 'по событию';
  if (t === 'webhook+cron') return 'смешанно';
  return 'email';
}

function minutesFromHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function ticksForRoutine(r: Routine): number[] {
  if (r.times.length > 0) {
    return r.times.map(minutesFromHHMM);
  }
  if (r.window) {
    const from = minutesFromHHMM(r.window.from.slice(0, 5));
    const to = minutesFromHHMM(r.window.to.slice(0, 5));
    const count = r.window.count;
    const out: number[] = [];
    const span = to >= from ? to - from : 24 * 60 - from + to;
    for (let i = 0; i < count; i++) {
      out.push((from + (span * i) / Math.max(count - 1, 1)) % (24 * 60));
    }
    return out;
  }
  return [];
}

export function RoutinesView() {
  const { highlightRoutineId, setHighlightRoutineId } = useApp();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [botFilter, setBotFilter] = useState<string>('all');
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  const bots = useMemo(
    () => data.nodes.filter((n) => n.type === 'bot'),
    [],
  );

  const filtered = useMemo(() => {
    return data.routines.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (botFilter !== 'all' && r.botId !== botFilter) return false;
      return true;
    });
  }, [statusFilter, botFilter]);

  const timed = filtered.filter(
    (r) => r.times.length > 0 || r.window,
  );
  const eventOnly = filtered.filter(
    (r) => r.times.length === 0 && !r.window,
  );

  useEffect(() => {
    if (!highlightRoutineId) return;
    const el = rowRefs.current[highlightRoutineId];
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const t = setTimeout(() => setHighlightRoutineId(null), 3000);
    return () => clearTimeout(t);
  }, [highlightRoutineId, setHighlightRoutineId]);

  function lastRunCell(r: Routine) {
    if (r.status === 'paused' && r.pausedSince) {
      return `на паузе с ${r.pausedSince}`;
    }
    return r.lastRun ?? '—';
  }

  return (
    <div className="routines-view">
      <div className="filters">
        {(
          [
            ['all', 'Все'],
            ['active', 'Работают'],
            ['paused', 'На паузе'],
            ['unknown', 'Не проверено'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`chip${statusFilter === id ? ' active' : ''}`}
            onClick={() => setStatusFilter(id)}
          >
            {label}
          </button>
        ))}
        <select
          className="filter-select"
          value={botFilter}
          onChange={(e) => setBotFilter(e.target.value)}
        >
          <option value="all">Все боты</option>
          {bots.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </select>
      </div>
      <table className="routines-table">
        <thead>
          <tr>
            <th>Бот</th>
            <th>Рутина</th>
            <th>Как запускается</th>
            <th>Расписание</th>
            <th>Статус</th>
            <th>Последний запуск</th>
            <th>Заметка</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((r) => {
            const bot = getNode(r.botId);
            return (
              <tr
                key={r.id}
                ref={(el) => {
                  rowRefs.current[r.id] = el;
                }}
                className={
                  highlightRoutineId === r.id ? 'highlight' : undefined
                }
              >
                <td>{bot?.title ?? r.botId}</td>
                <td>{r.title}</td>
                <td>{triggerLabel(r.trigger)}</td>
                <td>{r.schedule}</td>
                <td>
                  <span className={`badge ${r.status}`}>
                    {data.routineStatusLabels[r.status]}
                  </span>
                </td>
                <td>{lastRunCell(r)}</td>
                <td>{r.note}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="timeline-block">
        <h3>Суточная шкала (00:00–24:00)</h3>
        {timed.map((r) => {
          const bot = getNode(r.botId);
          const ticks = ticksForRoutine(r);
          return (
            <div key={r.id} className="timeline-row">
              <div>
                <strong>{r.title}</strong>
                <div style={{ color: 'var(--text-muted)' }}>
                  {bot?.title}
                </div>
              </div>
              <div className="timeline-bar">
                {ticks.map((min, i) => (
                  <span
                    key={i}
                    className={`timeline-tick${r.status !== 'active' ? ' paused' : ''}`}
                    style={{
                      left: `${(min / (24 * 60)) * 100}%`,
                      background:
                        r.status === 'active' ? '#3b82f6' : undefined,
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {eventOnly.length > 0 && (
        <div className="event-routines">
          <h3>Запускаются по событию</h3>
          <ul>
            {eventOnly.map((r) => {
              const bot = getNode(r.botId);
              return (
                <li key={r.id}>
                  {bot?.title}: {r.title} — {r.schedule}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}