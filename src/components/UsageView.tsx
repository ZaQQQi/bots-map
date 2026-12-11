import { useMemo, useState } from 'react';
import { formatPeriodRu } from '../lib/dates';
import { usageWeeks } from '../lib/usage';
import type { UsageItem } from '../types';
import { JournalHeader } from './JournalHeader';

function itemKey(item: UsageItem): string {
  return item.botId ?? item.label.toLocaleLowerCase('ru');
}

function formatPercent(value: number | undefined): string {
  if (value === undefined) return '—';
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value)}%`;
}

function formatDelta(current: number, previous: number): string {
  const delta = current - previous;
  const formatted = new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: 1,
  }).format(Math.abs(delta));
  if (delta === 0) return 'без изменений';
  return `${delta > 0 ? '+' : '−'}${formatted} п. п.`;
}

export function UsageView() {
  const [selectedId, setSelectedId] = useState(usageWeeks[0]?.id ?? '');
  const week = usageWeeks.find((item) => item.id === selectedId) ?? usageWeeks[0];
  const weekIndex = week ? usageWeeks.indexOf(week) : -1;
  const previousWeek = weekIndex >= 0 ? usageWeeks[weekIndex + 1] : undefined;
  const rows = useMemo(() => {
    if (!week) return [];
    const currentItems = new Map(week.items.map((item) => [itemKey(item), item]));
    const previousItems = new Map(
      (previousWeek?.items ?? []).map((item) => [itemKey(item), item]),
    );
    const keys = new Set([...currentItems.keys(), ...previousItems.keys()]);

    return [...keys]
      .map((key) => ({
        key,
        current: currentItems.get(key),
        previous: previousItems.get(key),
      }))
      .sort(
        (a, b) =>
          (b.current?.percent ?? -1) - (a.current?.percent ?? -1) ||
          (b.previous?.percent ?? -1) - (a.previous?.percent ?? -1),
      );
  }, [week, previousWeek]);

  if (!week) {
    return (
      <>
        <JournalHeader
          title="Расход лимита"
          desc="Еженедельная расшифровка расхода Grok Bot по ботам."
        />
        <div className="page-scroll">
          <div className="empty-state">Истории расхода пока нет.</div>
        </div>
      </>
    );
  }

  const total = week.items.reduce((sum, item) => sum + item.percent, 0);

  return (
    <>
      <JournalHeader
        title="Расход лимита"
        desc="Доли расхода Grok Bot по ботам. Лимит сбрасывается по пятницам около 18:09 (Минск)."
      >
        <div className="usage-nav">
          <label htmlFor="usage-week">Неделя</label>
          <select
            id="usage-week"
            className="filter-select"
            value={week.id}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {usageWeeks.map((item) => (
              <option key={item.id} value={item.id}>
                {formatPeriodRu(item.periodFrom, item.periodTo)}
              </option>
            ))}
          </select>
          <span className="muted">Снимков: {usageWeeks.length}</span>
        </div>
      </JournalHeader>
      <div className="page-scroll">
        <div className="usage-summary">
          <div className="report-total">
            <div className="value">{formatPercent(total)}</div>
            <div className="label">Сумма учтённых долей</div>
          </div>
          <div className="report-total">
            <div className="value">{week.items.length}</div>
            <div className="label">Ботов в расшифровке</div>
          </div>
          <div className="report-total">
            <div className="value">
              {previousWeek
                ? formatPeriodRu(previousWeek.periodFrom, previousWeek.periodTo)
                : 'Нет'}
            </div>
            <div className="label">Неделя для сравнения</div>
          </div>
        </div>

        <section className="usage-breakdown" aria-label="Расход по ботам">
          <div className="usage-breakdown__head">
            <h3>Доли расхода по ботам</h3>
            {previousWeek && (
              <span className="muted">
                Сравнение с {formatPeriodRu(previousWeek.periodFrom, previousWeek.periodTo)}
              </span>
            )}
          </div>
          {rows.map(({ key, current, previous }) => {
            const label = current?.label ?? previous?.label ?? key;
            return (
              <article className="usage-row" key={key}>
                <h4>{label}</h4>
                <div className="usage-row__metrics">
                  <UsageBar label="Эта неделя" value={current?.percent} />
                  {previousWeek && (
                    <UsageBar label="Прошлая неделя" value={previous?.percent} />
                  )}
                </div>
                <div className="usage-row__change">
                  {current && previous
                    ? formatDelta(current.percent, previous.percent)
                    : previousWeek
                      ? 'Нет данных для сравнения'
                      : 'Для сравнения нужна ещё одна неделя'}
                </div>
              </article>
            );
          })}
        </section>
        {week.note && <p className="usage-note">{week.note}</p>}
      </div>
    </>
  );
}

function UsageBar({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="usage-bar">
      <div className="usage-bar__caption">
        <span>{label}</span>
        <strong>{formatPercent(value)}</strong>
      </div>
      <div
        className="usage-bar__track"
        role={value === undefined ? undefined : 'progressbar'}
        aria-label={`${label}: ${formatPercent(value)}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        {value !== undefined && (
          <span className="usage-bar__fill" style={{ width: `${value}%` }} />
        )}
      </div>
    </div>
  );
}
