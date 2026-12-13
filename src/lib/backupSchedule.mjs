const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function lastDueDeadline(days, time, nowMs) {
  const now = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Minsk',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type) => parts.find((part) => part.type === type)?.value ?? '';
  const today = Date.UTC(Number(value('year')), Number(value('month')) - 1, Number(value('day')));
  const selected = new Set(days);
  let latest = null;
  for (let offset = 0; offset <= 7; offset += 1) {
    const date = new Date(today - offset * 86_400_000);
    if (!selected.has(WEEKDAYS[date.getUTCDay()])) continue;
    const dateText = [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, '0'),
      String(date.getUTCDate()).padStart(2, '0'),
    ].join('-');
    const deadline = Date.parse(`${dateText}T${time}:00+03:00`);
    if (deadline <= nowMs
      && nowMs - deadline <= 7 * 86_400_000
      && (latest === null || deadline > latest)) {
      latest = deadline;
    }
  }
  return latest;
}

export function shouldRunSchedule(lastScheduledRunAt, deadline) {
  return deadline !== null
    && (!lastScheduledRunAt || Date.parse(lastScheduledRunAt) < deadline);
}
