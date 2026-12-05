import notesRaw from '../data/notes.json';
import reportsRaw from '../data/reports.json';
import { GENERAL_NOTE_RECIPIENT, isArchiveStatus, isOpenStatus } from './noteRules.mjs';
import type {
  Note,
  NoteSeverity,
  NoteStatus,
  NoteType,
  NotesFile,
  Report,
  ReportChangeType,
  ReportsFile,
} from '../types';

/** Замечания как они записаны в notes.json (без учёта нажатий, ещё не внесённых в данные) */
export let baseNotes: Note[] = (notesRaw as unknown as NotesFile).notes;

/** Отчёты: новые сверху */
export let reports: Report[] = sortReports((reportsRaw as unknown as ReportsFile).reports);

function sortReports(list: Report[]): Report[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date));
}

/** Десктоп: подменить замечания и отчёты на прочитанные с диска (до первого рендера) */
export function setJournalData(notes: Note[], reps: Report[]) {
  baseNotes = notes;
  reports = sortReports(reps);
}

export const NOTE_TYPE_LABELS: Record<NoteType, string> = {
  error: 'Ошибка',
  suggestion: 'Предложение',
  improvement: 'Улучшение',
  risk: 'Риск',
};

export const NOTE_SEVERITY_LABELS: Record<NoteSeverity, string> = {
  low: 'Низкая',
  medium: 'Средняя',
  high: 'Высокая',
};

export const NOTE_STATUS_LABELS: Record<NoteStatus, string> = {
  new: 'Новое',
  sent: 'Отправлено ботам',
  in_progress: 'В работе',
  fixed: 'Исправлено',
  confirmed: 'Подтверждено',
  dismissed: 'Отклонено',
  rejected: 'Отклонено',
};

export const CHANGE_TYPE_LABELS: Record<ReportChangeType, string> = {
  bot_added: 'Новый бот',
  bot_removed: 'Бот убран',
  bot_state: 'Состояние бота',
  routine_added: 'Новая рутина',
  routine_removed: 'Рутина удалена',
  routine_paused: 'Рутина на паузе',
  routine_resumed: 'Рутина возобновлена',
  schedule_changed: 'Расписание изменено',
  link_changed: 'Связи изменены',
  other: 'Другое',
};

const SEVERITY_ORDER: Record<NoteSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};
/** Исправленные идут первыми: они ждут подтверждения Di */
const STATUS_ORDER: Record<NoteStatus, number> = {
  fixed: 0,
  new: 1,
  sent: 2,
  in_progress: 3,
  rejected: 4,
  confirmed: 5,
  dismissed: 6,
};

/** Открытое = новое, в работе или исправленное, но ещё не подтверждённое */
export function isOpenNote(n: Note): boolean {
  return isOpenStatus(n.status);
}

/** Открытые сверху, внутри — по важности, потом новые даты */
export function compareNotes(a: Note, b: Note): number {
  return (
    STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
    SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
    b.date.localeCompare(a.date) ||
    a.id.localeCompare(b.id)
  );
}

export function openNotes(list: Note[]): Note[] {
  return list.filter(isOpenNote);
}

export function notesCountByStatus(list: Note[]): Record<NoteStatus, number> {
  const out: Record<NoteStatus, number> = {
    new: 0,
    sent: 0,
    in_progress: 0,
    fixed: 0,
    confirmed: 0,
    dismissed: 0,
    rejected: 0,
  };
  for (const n of list) out[n.status]++;
  return out;
}

export function openNotesCount(list: Note[]): number {
  return openNotes(list).length;
}

export function getNote(list: Note[], id: string): Note | undefined {
  return list.find((n) => n.id === id);
}

/** Замечания бота (в том числе по его рутинам); архив не включаем */
export function notesForBot(list: Note[], botId: string): Note[] {
  return list
    .filter((n) => n.botId === botId && n.status !== 'confirmed')
    .sort(compareNotes);
}

export function getReport(id: string): Report | undefined {
  return reports.find((r) => r.id === id);
}

export function latestReport(): Report | undefined {
  return reports[0];
}

/** Отчёт, в котором замечание было записано */
export function reportForNote(noteId: string): Report | undefined {
  return [...reports]
    .reverse()
    .find((r) => r.notesOpened.includes(noteId));
}

/** Бот-адресат отправки на исправление: бот замечания, для общего замечания (botId = null) — Начальника. */
export function noteRecipientId(n: Note): string {
  return n.botId ?? GENERAL_NOTE_RECIPIENT;
}

export function isArchivedNote(n: Note): boolean {
  return isArchiveStatus(n.status);
}

/** Дата для сортировки и фильтра периода в архиве */
export function archiveDate(n: Note): string {
  if (n.status === 'dismissed') return (n.dismissedAt ?? '').slice(0, 10);
  return n.confirmedAt ?? '';
}
