import notesRaw from '../data/notes.json';
import reportsRaw from '../data/reports.json';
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

export const notes: Note[] = (notesRaw as unknown as NotesFile).notes;

/** Отчёты: новые сверху */
export const reports: Report[] = [
  ...(reportsRaw as unknown as ReportsFile).reports,
].sort((a, b) => b.date.localeCompare(a.date));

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
  in_progress: 'В работе',
  resolved: 'Решено',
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
const STATUS_ORDER: Record<NoteStatus, number> = {
  new: 0,
  in_progress: 1,
  resolved: 2,
  rejected: 3,
};

export function isOpenNote(n: Note): boolean {
  return n.status === 'new' || n.status === 'in_progress';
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

export function openNotes(): Note[] {
  return notes.filter(isOpenNote);
}

export function openNotesCount(): number {
  return openNotes().length;
}

export function notesCountByStatus(): Record<NoteStatus, number> {
  const out: Record<NoteStatus, number> = {
    new: 0,
    in_progress: 0,
    resolved: 0,
    rejected: 0,
  };
  for (const n of notes) out[n.status]++;
  return out;
}

export function getNote(id: string): Note | undefined {
  return notes.find((n) => n.id === id);
}

/** Замечания бота: его собственные и по его рутинам (у рутины botId = бот) */
export function notesForBot(botId: string): Note[] {
  return notes.filter((n) => n.botId === botId).sort(compareNotes);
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
