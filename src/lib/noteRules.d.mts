import type { Note } from '../types';

export interface ConfirmAction {
  id: string;
  noteId: string;
  action: 'confirm' | 'return' | 'send' | 'unsend' | 'dismiss' | 'restore';
  /** ISO-время нажатия, с часовым поясом */
  at: string;
  /** Локальная дата нажатия, YYYY-MM-DD */
  date: string;
  comment?: string | null;
  chosen?: number[];
}

export interface ConfirmationsFile {
  version: 1;
  actions: ConfirmAction[];
}

export const NOTE_TYPES: string[];
export const NOTE_SEVERITIES: string[];
export const NOTE_STATUSES: string[];
export const OPEN_STATUSES: string[];
export const ACTION_KINDS: string[];
export const GENERAL_NOTE_RECIPIENT: string;
export const SENDABLE_STATUSES: string[];
export const ARCHIVE_STATUSES: string[];
export const DISMISSABLE_STATUSES: string[];
export function isArchiveStatus(status: string): boolean;
export function canDismiss(note: Note): boolean;
export const ACTION_ID_RE: RegExp;
export function isOpenStatus(status: string): boolean;
export function actionShapeError(a: unknown): string | null;
export function parseConfirmations(json: unknown): {
  actions: ConfirmAction[];
  errors: string[];
};
export function mergeActions(...lists: (ConfirmAction[] | undefined)[]): ConfirmAction[];
export function appliedIds(notes: Note[]): Set<string>;
export function applyAction(
  note: Note,
  action: ConfirmAction,
): { ok: true; note: Note } | { ok: false; reason: string };
export function applyActions(
  notes: Note[],
  actions: ConfirmAction[],
): {
  notes: Note[];
  applied: { action: ConfirmAction; noteId: string }[];
  skipped: { action: ConfirmAction; reason: string; already?: boolean }[];
};
