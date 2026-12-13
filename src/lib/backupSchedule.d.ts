export function lastDueDeadline(days: string[], time: string, nowMs: number): number | null;
export function shouldRunSchedule(lastScheduledRunAt: string | null, deadline: number | null): boolean;
