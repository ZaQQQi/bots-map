/**
 * Нажатия «Подтверждаю» / «Не исправлено, вернуть» в десктоп-приложении.
 *
 * Нажатие сразу меняет вид (оверлей поверх notes.json) и запоминается в localStorage окна,
 * чтобы не пропасть при закрытии. В notes.json и в git оно попадает только по кнопке
 * «Сохранить в git» (Rust: запись файла, пересборка dist, commit, push).
 * Действие, уже записанное в notes.json (id в notes[].appliedActions), из локального списка убирается.
 *
 * В веб-версии (file://) кнопки подтверждения не показываются: там только просмотр.
 */
import { useMemo, useSyncExternalStore } from 'react';
import type { Note } from '../types';
import { baseNotes } from './journal';
import { isDesktop } from './desktop';
import { applyActions, parseConfirmations, type ConfirmAction } from './noteRules.mjs';

const LS_KEY = 'bots-map.desktop.pending.v1';

interface Persisted {
  version: 1;
  actions: ConfirmAction[];
}

export interface Snapshot {
  actions: ConfirmAction[];
  /** замечания, изменённые несохранёнными нажатиями */
  pendingNoteIds: ReadonlySet<string>;
  undoable: ConfirmAction | null;
}

function loadPersisted(): Persisted {
  if (!isDesktop()) return { version: 1, actions: [] };
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return { version: 1, actions: [] };
    const p = JSON.parse(raw) as Partial<Persisted>;
    return { version: 1, actions: parseConfirmations({ actions: p.actions ?? [] }).actions };
  } catch {
    return { version: 1, actions: [] };
  }
}

let persisted: Persisted = loadPersisted();
// Уже записанные в данные нажатия (после «Сохранить в git» или обновления данных) убираем
persisted = { version: 1, actions: applicable(persisted.actions) };

function applicable(actions: ConfirmAction[]): ConfirmAction[] {
  const ok = new Set(applyActions(baseNotes, actions).applied.map((x) => x.action.id));
  return actions.filter((a) => ok.has(a.id));
}

function savePersisted() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(persisted));
  } catch {
    /* localStorage недоступен */
  }
}

let undoable: ConfirmAction | null = null;
const listeners = new Set<() => void>();
let snapshot: Snapshot = buildSnapshot();

function buildSnapshot(): Snapshot {
  const res = applyActions(baseNotes, persisted.actions);
  return {
    actions: persisted.actions,
    pendingNoteIds: new Set(res.applied.map((x) => x.noteId)),
    undoable,
  };
}

function emit() {
  snapshot = buildSnapshot();
  listeners.forEach((l) => l());
}

function setActions(actions: ConfirmAction[]) {
  persisted = { version: 1, actions };
  savePersisted();
  emit();
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getSnapshot(): Snapshot {
  return snapshot;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function nowStamp(): { at: string; date: string } {
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const at =
    `${date}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  return { at, date };
}

function newId(): string {
  return `a-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Нажатие кнопки (только десктоп). */
export function addAction(kind: 'confirm' | 'return', noteId: string, comment?: string): ConfirmAction {
  const { at, date } = nowStamp();
  const action: ConfirmAction = {
    id: newId(),
    noteId,
    action: kind,
    at,
    date,
    ...(kind === 'return' ? { comment: (comment ?? '').trim() } : {}),
  };
  undoable = action;
  setActions([...persisted.actions, action]);
  return action;
}

export function dismissUndo(): void {
  if (undoable) {
    undoable = null;
    emit();
  }
}

/** Отменить нажатие, пока оно не сохранено в git. */
export function undoAction(id: string): void {
  undoable = null;
  setActions(persisted.actions.filter((a) => a.id !== id));
}

/** Отбросить все несохранённые нажатия. */
export function discardAll(): void {
  undoable = null;
  setActions([]);
}

/** После сохранения или перечитывания данных с диска: убрать нажатия, которые уже в notes.json. */
export function reconcileWithData(): void {
  const keep = applicable(persisted.actions);
  undoable = null;
  setActions(keep);
}

export interface EffectiveNotes {
  notes: Note[];
  pendingNoteIds: ReadonlySet<string>;
  snapshot: Snapshot;
}

export function useNotes(): EffectiveNotes {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => {
    const res = applyActions(baseNotes, snap.actions);
    return { notes: res.notes, pendingNoteIds: snap.pendingNoteIds, snapshot: snap };
  }, [snap]);
}
