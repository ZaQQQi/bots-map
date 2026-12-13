/// <reference types="vite/client" />

declare module '*.mjs' {
  export function findSecret(text: string): { fragment: string; description: string } | null;
  export function scanSecrets(text: string, fileName: string): void;
  export function lastDueDeadline(days: string[], time: string, nowMs: number): number | null;
  export function shouldRunSchedule(lastScheduledRunAt: string | null, deadline: number | null): boolean;
}