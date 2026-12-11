import usageRaw from '../data/usage.json';
import { formatPeriodRu } from './dates';
import type { UsageFile, UsageWeek } from '../types';

export interface UsageWeekDates {
  from: string;
  to: string;
}

export function parseUsageWeek(value: string): UsageWeekDates | null {
  const match = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec(value);
  if (!match) return null;
  return { from: match[1], to: match[2] };
}

export function formatUsageWeekRu(value: string): string {
  const dates = parseUsageWeek(value);
  return dates ? formatPeriodRu(dates.from, dates.to) : value;
}

export function formatUsageDateTimeMinsk(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const minsk = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  const day = `${minsk.getUTCDate()}`.padStart(2, '0');
  const month = `${minsk.getUTCMonth() + 1}`.padStart(2, '0');
  return `${day}.${month}.${minsk.getUTCFullYear()}, ${`${minsk.getUTCHours()}`.padStart(2, '0')}:${`${minsk.getUTCMinutes()}`.padStart(2, '0')} (Минск, UTC+3)`;
}

export function formatUsageDayRu(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekdays = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  return `${weekdays[date.getUTCDay()]} ${day}.${month}`;
}

export const usageWeeks: UsageWeek[] = (usageRaw as unknown as UsageFile).weeks
  .slice()
  .sort((a, b) => {
    const aFrom = parseUsageWeek(a.week)?.from ?? '';
    const bFrom = parseUsageWeek(b.week)?.from ?? '';
    return bFrom.localeCompare(aFrom);
  });
