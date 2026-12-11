import usageRaw from '../data/usage.json';
import type { UsageFile, UsageWeek } from '../types';

export const usageWeeks: UsageWeek[] = (usageRaw as unknown as UsageFile).weeks
  .slice()
  .sort((a, b) => b.periodTo.localeCompare(a.periodTo));
