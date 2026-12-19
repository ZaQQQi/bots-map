import { useState } from 'react';
import {
  formatUsageDateTimeMinsk,
  formatUsageDayRu,
  formatUsageWeekRu,
  parseUsageWeek,
  usageWeeks,
} from '../lib/usage';
import type { UsagePct, UsageWeek } from '../types';
import { JournalHeader } from './JournalHeader';

const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const usdFormat = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatPercent(value: UsagePct | null | undefined): string {
  if (value === null || value === undefined) return 'нет данных';
  if (typeof value === 'string') {
    return /^<\s*\d+(?:[.,]\d+)?$/.test(value) ? `${value}%` : value;
  }
  return `${numberFormat.format(value)}%`;
}

/** Числовое значение доли для полос: «<1» → 0,5; нет данных → 0. */
function pctToNumber(value: UsagePct | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  if (typeof value === 'string') {
    const match = /^<\s*(\d+(?:[.,]\d+)?)$/.exec(value.trim());
    if (match) return Math.min(100, Number(match[1].replace(',', '.')) / 2);
  }
  return 0;
}

function formatCount(value: UsagePct): string {
  return typeof value === 'string' ? value : numberFormat.format(value);
}

function formatPercentageDelta(current: UsagePct | null, previous: UsagePct | null): string {
  if (typeof current !== 'number' || typeof previous !== 'number') return '—';
  const delta = current - previous;
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
  return `${sign}${numberFormat.format(Math.abs(delta))} п. п. к прошлой неделе`;
}

function formatCreditsDelta(current: number, previous: number): string {
  const delta = current - previous;
  if (delta === 0) return `0,00 $ к прошлой неделе`;
  const sign = delta > 0 ? '+' : '−';
  return `${sign}${usdFormat.format(Math.abs(delta))} к прошлой неделе`;
}

function formatWeekRange(week: UsageWeek): string {
  const dates = parseUsageWeek(week.week);
  return dates ? formatUsageWeekRu(week.week) : week.week;
}

function weekSelectLabel(week: UsageWeek): string {
  return formatWeekRange(week);
}

type ComparisonProps =
  | { current: UsagePct | null; previous: UsagePct | null | undefined; kind: 'percentage' }
  | { current: number; previous: number | undefined; kind: 'credits' };

function Comparison({ current, previous, kind }: ComparisonProps) {
  if (previous === undefined) return <span className="usage-comparison">—</span>;
  const text =
    kind === 'credits'
      ? formatCreditsDelta(current, previous)
      : formatPercentageDelta(current, previous);
  return <span className="usage-comparison">{text}</span>;
}

export function UsageView() {
  const [selectedWeek, setSelectedWeek] = useState(usageWeeks[0]?.week ?? '');
  const week = usageWeeks.find((item) => item.week === selectedWeek) ?? usageWeeks[0];
  const weekIndex = week ? usageWeeks.indexOf(week) : -1;
  const previousWeek = weekIndex >= 0 ? usageWeeks[weekIndex + 1] : undefined;
  const previousBots = new Map((previousWeek?.byBot ?? []).map((bot) => [bot.bot, bot]));

  if (!week) {
    return (
      <>
        <JournalHeader
          title="Расход лимита"
          desc="Еженедельные снимки расхода Grok Bot и общего лимита."
        />
        <div className="page-scroll">
          <div className="empty-state">Истории расхода пока нет.</div>
        </div>
      </>
    );
  }

  const days = Object.entries(week.byDayUtc).sort(([a], [b]) => a.localeCompare(b));

  return (
    <>
      <JournalHeader
        title="Расход лимита"
        desc={`Период: ${formatWeekRange(week)}`}
      >
        <div className="usage-nav">
          <label htmlFor="usage-week">Неделя</label>
          <select
            id="usage-week"
            className="filter-select"
            value={week.week}
            onChange={(event) => setSelectedWeek(event.target.value)}
          >
            {usageWeeks.map((item) => (
              <option key={item.week} value={item.week}>
                {weekSelectLabel(item)}
              </option>
            ))}
          </select>
        </div>
      </JournalHeader>

      <div className="page-scroll">
        <section className="usage-overview" aria-label="Использование лимита">
          <div className="usage-limit">
            <div className="usage-limit__title">
              <h3>Использование лимита</h3>
              <strong>{formatPercent(week.limitUsedPct)}</strong>
            </div>
            <div
              className="usage-bar__track usage-limit__track"
              role="progressbar"
              aria-label={`Израсходовано ${formatPercent(week.limitUsedPct)} лимита`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={week.limitUsedPct ?? undefined}
            >
              <span className="usage-bar__fill" style={{ width: `${pctToNumber(week.limitUsedPct)}%` }} />
            </div>
            <div className="usage-limit__title usage-limit__title--grok">
              <span>Доля Grok Bot</span>
              <strong>{formatPercent(week.grokBotUsedPct)}</strong>
            </div>
            <div
              className="usage-bar__track usage-limit__track usage-limit__track--grok"
              role="progressbar"
              aria-label={`Доля Grok Bot ${formatPercent(week.grokBotUsedPct)}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={week.grokBotUsedPct ?? undefined}
            >
              <span className="usage-bar__fill" style={{ width: `${pctToNumber(week.grokBotUsedPct)}%` }} />
            </div>
            {week.limitUsedPct === null && week.grokBotUsedPct === null ? (
              <p className="usage-limit__summary">
                Процент лимита за эту неделю в снимке недоступен (снимок сделан после сброса)
              </p>
            ) : (
              <p className="usage-limit__summary">
                Израсходовано {formatPercent(week.limitUsedPct)} лимита, из них Grok Bot{' '}
                {formatPercent(week.grokBotUsedPct)}
              </p>
            )}
            {week.sharedWithCursor && (
              <p className="usage-shared">Лимит общий с Cursor</p>
            )}
          </div>

          <div className="usage-credits">
            <span className="usage-card__label">Остаток кредитов</span>
            <strong>{usdFormat.format(week.creditsLeftUsd)}</strong>
          </div>
        </section>

        <section className="usage-period-meta" aria-label="Время снимка и сброса">
          <div>
            <span>Снимок</span>
            <strong>{formatUsageDateTimeMinsk(week.takenAt)}</strong>
          </div>
          <div>
            <span>Сброс лимита</span>
            <strong>{formatUsageDateTimeMinsk(week.resetAt)}</strong>
          </div>
        </section>
        <section className="usage-comparisons" aria-label="Сравнение с прошлой неделей">
          <div>
            <span>Изменение расхода лимита:</span>
            <Comparison
              current={week.limitUsedPct}
              previous={previousWeek?.limitUsedPct}
              kind="percentage"
            />
          </div>
          <div>
            <span>Изменение доли Grok Bot:</span>
            <Comparison
              current={week.grokBotUsedPct}
              previous={previousWeek?.grokBotUsedPct}
              kind="percentage"
            />
          </div>
          <div>
            <span>Изменение остатка кредитов:</span>
            <Comparison
              current={week.creditsLeftUsd}
              previous={previousWeek?.creditsLeftUsd}
              kind="credits"
            />
          </div>
        </section>

        {previousWeek ? (
          <p className="usage-previous-label">
            Изменения к прошлой неделе: {formatWeekRange(previousWeek)}
          </p>
        ) : (
          <p className="usage-previous-label">
            Прошлой недели в истории нет, сравнивать не с чем.
          </p>
        )}

        <section className="usage-section" aria-label="Расход по дням">
          <div className="usage-section__head">
            <h3>Расход по дням</h3>
            <span className="muted">дни по UTC</span>
          </div>
          <div className="usage-days">
            {days.map(([date, value]) => (
              <div className="usage-day" key={date}>
                <strong className="usage-day__value">{formatPercent(value)}</strong>
                <div className="usage-day__chart">
                  <span className="usage-day__fill" style={{ height: `${pctToNumber(value)}%` }} />
                </div>
                <span className="usage-day__date">{formatUsageDayRu(date)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="usage-section" aria-label="Расход по ботам">
          <div className="usage-section__head">
            <h3>Расход по ботам</h3>
            <span className="muted">Доля за период</span>
          </div>
          <div className="usage-list">
            {week.byBot.map((bot) => {
              const prior = previousBots.get(bot.bot);
              return (
                <article className="usage-item" key={bot.bot}>
                  <div className="usage-item__main">
                    <strong>{bot.bot}</strong>
                    <span>{formatPercent(bot.pct)}</span>
                  </div>
                  <div className="usage-item__breakdown">
                    {bot.chats !== undefined && <span>чаты: {formatCount(bot.chats)}</span>}
                    {bot.bot2bot !== undefined && (
                      <span>переписка ботов: {formatCount(bot.bot2bot)}</span>
                    )}
                    {bot.routines !== undefined && (
                      <span>рутины: {formatCount(bot.routines)}</span>
                    )}
                  </div>
                  <Comparison
                    current={bot.pct}
                    previous={prior?.pct}
                    kind="percentage"
                  />
                </article>
              );
            })}
          </div>
        </section>

        <section className="usage-section" aria-label="Расход по рутинам">
          <div className="usage-section__head">
            <h3>Расход по рутинам</h3>
            <span className="muted">Доля за период</span>
          </div>
          <div className="usage-list">
            {week.byRoutine.map((routine, index) => (
              <article className="usage-item usage-item--routine" key={`${routine.routine}-${index}`}>
                <strong>{routine.routine}</strong>
                <span>{formatPercent(routine.pct)}</span>
              </article>
            ))}
          </div>
          <p className="usage-not-routines">
            Не из рутин: {formatPercent(week.notFromRoutinePct)}
          </p>
        </section>

        <p className="usage-note">{week.note}</p>
        <p className="usage-cursor-note">Расход Cursor не входит.</p>
      </div>
    </>
  );
}
