import { Lock, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

const DIALOG_PANEL_ID = 'counter-list-dialog-panel';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  botsInSection,
  data,
  getNode,
  getSection,
  resolveGraphSectionForNode,
  routinesForBot,
  routinesInSection,
  sectionRoute,
  triggerHumanLabel,
} from '../lib/data';
import type { BotNodeData, NodeState, Routine } from '../types';
import { NodeAvatar } from './NodeAvatar';

export type CounterDialogMode =
  | 'bots'
  | 'routines-active'
  | 'routines-paused'
  | 'routines-unknown';

const TITLES: Record<CounterDialogMode, string> = {
  bots: 'Боты',
  'routines-active': 'Рутины работают',
  'routines-paused': 'Рутины на паузе',
  'routines-unknown': 'Рутины не проверено',
};

function nextRunLabel(r: Routine): string {
  const nr = r.nextRun;
  if (nr && nr.trim()) return nr;
  if (
    (r.trigger === 'webhook' || r.trigger === 'email') &&
  r.status === 'active'
  ) {
    return 'по событию, ближайший запуск не задан';
  }
  return 'нет данных';
}

function sinceLabel(r: Routine): string {
  const s = r.since;
  if (s && s.trim()) return s;
  return 'нет данных';
}

function scheduleText(r: Routine): string {
  return r.schedule?.trim() ? r.schedule : 'нет данных';
}

function FieldRows({
  fields,
  showSensitive,
}: {
  fields: Routine['fields'];
  showSensitive: boolean;
}) {
  if (!fields.length) return null;
  return (
    <div className="counter-list__fields">
      {fields.map((f, i) => (
        <div key={i} className="field-row">
          <span>{f.label}</span>
          <span>
            {f.sensitive && !showSensitive ? (
              <span className="masked">
                <Lock size={12} /> ••••••••
              </span>
            ) : (
              f.value
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CounterListDialog({
  sectionId,
  mode,
  onClose,
  returnFocusRef,
}: {
  sectionId: string;
  mode: CounterDialogMode;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const {
    showSensitive,
    setSelectedNodeId,
    setPendingSelectNodeId,
    bumpGraphKey,
  } = useApp();

  const section = getSection(sectionId);
  const [botFilter, setBotFilter] = useState<string>('all');
  const [botStateFilter, setBotStateFilter] = useState<'all' | NodeState>(
    'all',
  );

  const routinesBase = useMemo(() => {
    if (!section) return [];
    const list = routinesInSection(section);
    if (mode === 'routines-active') {
      return list.filter((r) => r.status === 'active');
    }
    if (mode === 'routines-paused') {
      return list.filter((r) => r.status === 'paused');
    }
    if (mode === 'routines-unknown') {
      return list.filter((r) => r.status === 'unknown');
    }
    return [];
  }, [section, mode]);

  const routinesFiltered = useMemo(() => {
    if (botFilter === 'all') return routinesBase;
    return routinesBase.filter((r) => r.botId === botFilter);
  }, [routinesBase, botFilter]);

  const botOptions = useMemo(() => {
    const ids = new Set(routinesBase.map((r) => r.botId));
    return [...ids]
      .map((id) => getNode(id))
      .filter((n): n is BotNodeData => !!n);
  }, [routinesBase]);

  const botsList = useMemo(() => {
    if (!section) return [];
    let list = botsInSection(section);
    if (botStateFilter !== 'all') {
      list = list.filter((b) => b.state === botStateFilter);
    }
    return list;
  }, [section, botStateFilter]);

  useEffect(() => {
    setBotFilter('all');
    setBotStateFilter('all');
    closeRef.current?.focus();
  }, [mode, sectionId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    return () => {
      returnFocusRef.current?.focus();
    };
  }, [returnFocusRef]);

  useEffect(() => {
    const root = panelRef.current;
    if (!root) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusable = root.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    root.addEventListener('keydown', onKey);
    return () => root.removeEventListener('keydown', onKey);
  }, []);

  function goToBot(botId: string) {
    onClose();
    const targetSection = resolveGraphSectionForNode(botId, sectionId);
    const needsNav =
      section?.kind !== 'graph' ||
      !section.nodeIds.includes(botId) ||
      targetSection !== sectionId;

    if (needsNav) {
      setPendingSelectNodeId(botId);
      navigate({
        pathname: sectionRoute(targetSection),
        search: location.search,
      });
    } else {
      setSelectedNodeId(botId);
      bumpGraphKey();
    }
  }

  if (!section || !mode) return null;

  const isRoutines = mode !== 'bots';
  const count = isRoutines ? routinesFiltered.length : botsList.length;

  return (
    <div
      className="counter-list-overlay"
      role="presentation"
      onClick={onClose}
    >
      <div
        id={DIALOG_PANEL_ID}
        ref={panelRef}
        className="counter-list-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="counter-list-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="counter-list-dialog__head">
          <div>
            <h3 id="counter-list-dialog-title">{TITLES[mode]}</h3>
            <p className="counter-list-dialog__meta">
              {count} {isRoutines ? 'рутин' : 'ботов'}
              {sectionId !== 'all' && <> · раздел «{section.title}»</>}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="counter-list-dialog__close"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {isRoutines && (
          <div className="filters">
            <select
              className="filter-select"
              value={botFilter}
              onChange={(e) => setBotFilter(e.target.value)}
              aria-label="Фильтр по боту"
            >
              <option value="all">Все боты</option>
              {botOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'bots' && (
          <div className="filters">
            {(
              [
                ['all', 'Все'],
                ['active', data.stateLabels.active],
                ['idle', data.stateLabels.idle],
                ['dormant', data.stateLabels.dormant],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`chip${botStateFilter === id ? ' active' : ''}`}
                onClick={() => setBotStateFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="counter-list-dialog__body">
          {isRoutines && routinesFiltered.length === 0 && (
            <p className="counter-list-empty">
              Нет рутин по выбранному фильтру
            </p>
          )}
          {isRoutines &&
            routinesFiltered.map((r) => (
              <article key={r.id} className="counter-list-card">
                <div className="counter-list-card__title">{r.title}</div>
                <button
                  type="button"
                  className="counter-list-link"
                  onClick={() => goToBot(r.botId)}
                >
                  {getNode(r.botId) && (
                    <NodeAvatar node={getNode(r.botId)!} size={22} />
                  )}
                  {getNode(r.botId)?.title ?? r.botId}
                </button>
                <div>
                  <span className={`badge ${r.status}`}>
                    {data.routineStatusLabels[r.status]}
                  </span>
                </div>
                <dl className="counter-list-dl">
                  <div>
                    <dt>Как запускается</dt>
                    <dd>
                      {triggerHumanLabel(r.trigger)} · {scheduleText(r)}
                    </dd>
                  </div>
                  <div>
                    <dt>Последний запуск</dt>
                    <dd>{r.lastRun ?? 'нет данных'}</dd>
                  </div>
                  {r.status === 'paused' && (
                    <div>
                      <dt>На паузе с</dt>
                      <dd>{r.pausedSince ?? 'нет данных'}</dd>
                    </div>
                  )}
                  {r.status === 'active' && (
                    <div>
                      <dt>Работает с</dt>
                      <dd>{sinceLabel(r)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Следующий запуск</dt>
                    <dd>{nextRunLabel(r)}</dd>
                  </div>
                </dl>
                {r.note?.trim() && (
                  <p className="counter-list-note">{r.note}</p>
                )}
                <FieldRows fields={r.fields} showSensitive={showSensitive} />
              </article>
            ))}

          {mode === 'bots' &&
            botsList.map((b) => {
              const rs = routinesForBot(b.id);
              const active = rs.filter((x) => x.status === 'active').length;
              const paused = rs.filter((x) => x.status === 'paused').length;
              const activity = b.lastActivity
                ? `${b.lastActivity}${b.lastActivityNote ? ` — ${b.lastActivityNote}` : ''}`
                : 'нет данных';
              return (
                <button
                  key={b.id}
                  type="button"
                  className="counter-list-card counter-list-card--clickable"
                  onClick={() => goToBot(b.id)}
                >
                  <div className="counter-list-card__head">
                    <NodeAvatar node={b} size={36} />
                    <div className="counter-list-card__title">{b.title}</div>
                  </div>
                  <div>{data.stateLabels[b.state]}</div>
                  <div className="counter-list-muted">
                    Последняя активность: {activity}
                  </div>
                  <div className="counter-list-muted">
                    рутин работает {active}, на паузе {paused}
                  </div>
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
}