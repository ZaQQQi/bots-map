const MONTHS_GEN = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

function parts(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** «4 декабря 2026» */
export function formatDateRu(iso: string): string {
  const p = parts(iso);
  if (!p) return iso;
  return `${p[2]} ${MONTHS_GEN[p[1] - 1]} ${p[0]}`;
}

/** «4 дек» (без года) */
export function formatDayMonthRu(iso: string): string {
  const p = parts(iso);
  if (!p) return iso;
  return `${p[2]} ${MONTHS_SHORT[p[1] - 1]}`;
}

/** «27 ноября — 2 декабря 2026» или «2 декабря 2026», если границы совпали */
export function formatPeriodRu(from: string, to: string): string {
  if (from === to) return formatDateRu(to);
  const a = parts(from);
  const b = parts(to);
  if (!a || !b) return `${from} — ${to}`;
  if (a[0] === b[0]) {
    return `${a[2]} ${MONTHS_GEN[a[1] - 1]} — ${formatDateRu(to)}`;
  }
  return `${formatDateRu(from)} — ${formatDateRu(to)}`;
}

/** «4 декабря 2026, 21:47» из ISO-времени (время берётся как записано, без пересчёта пояса) */
export function formatDateTimeRu(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!m) return formatDateRu(iso);
  return `${formatDateRu(m[1])}, ${m[2]}:${m[3]}`;
}
