/**
 * Подтверждения замечаний («Подтверждаю» / «Не исправлено, вернуть»).
 *
 * Приложение статическое и открывается через file://, поэтому нажатия сохраняются так:
 *  1. localStorage — мгновенно, интерфейс сразу показывает результат (замечание уходит в архив);
 *  2. файл inbox/confirmations.json в папке проекта — через File System Access API. Папку нужно выбрать один
 *     раз, хэндл хранится в IndexedDB. Это файл, который читает пятничная рутина;
 *  3. запасной путь — кнопка «Скачать подтверждения»: файл bots-map-confirmations.json в «Загрузки».
 * Рутина применяет действия к notes.json (scripts/apply-confirmations.mjs); применённые действия
 * (id в notes[].appliedActions) приложение само убирает из локального списка.
 */
import { useMemo, useSyncExternalStore } from 'react';
import type { Note } from '../types';
import { baseNotes } from './journal';
import {
  applyActions,
  mergeActions,
  parseConfirmations,
  type ConfirmAction,
  type ConfirmationsFile,
} from './noteRules.mjs';

const LS_KEY = 'bots-map.confirmations.v1';
const DB_NAME = 'bots-map';
const DB_STORE = 'handles';
const DB_KEY = 'projectDir';
const FILE_DIR = 'inbox';
const FILE_NAME = 'confirmations.json';
export const DOWNLOAD_NAME = 'bots-map-confirmations.json';

export type FolderState = 'unsupported' | 'none' | 'prompt' | 'granted' | 'denied';

interface Persisted {
  version: 1;
  actions: ConfirmAction[];
  /** id действий, записанных в файл папки проекта */
  syncedIds: string[];
  /** id действий, скачанных кнопкой «Скачать подтверждения» */
  downloadedIds: string[];
  /** отменённые действия, которые нужно убрать из файла при следующей записи */
  removedIds: string[];
}

export interface Snapshot {
  actions: ConfirmAction[];
  syncedIds: ReadonlySet<string>;
  downloadedIds: ReadonlySet<string>;
  folder: FolderState;
  folderName: string | null;
  busy: boolean;
  message: { kind: 'ok' | 'error'; text: string } | null;
  /** Последнее действие, которое ещё можно отменить */
  undoable: ConfirmAction | null;
}

/* ---------- хранилище ---------- */

function emptyPersisted(): Persisted {
  return { version: 1, actions: [], syncedIds: [], downloadedIds: [], removedIds: [] };
}

function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return emptyPersisted();
    const p = JSON.parse(raw) as Partial<Persisted>;
    const parsed = parseConfirmations({ actions: p.actions ?? [] });
    return {
      version: 1,
      actions: parsed.actions,
      syncedIds: p.syncedIds ?? [],
      downloadedIds: p.downloadedIds ?? [],
      removedIds: p.removedIds ?? [],
    };
  } catch {
    return emptyPersisted();
  }
}

let persisted: Persisted = loadPersisted();
// Действия, уже внесённые в данные (notes.json пересобран рутиной) или неприменимые, из локального списка убираем
{
  const keepIds = new Set(applyActions(baseNotes, persisted.actions).applied.map((x) => x.action.id));
  const keep = persisted.actions.filter((a) => keepIds.has(a.id));
  if (keep.length !== persisted.actions.length) {
    persisted = {
      ...persisted,
      actions: keep,
      syncedIds: persisted.syncedIds.filter((id) => keepIds.has(id)),
      downloadedIds: persisted.downloadedIds.filter((id) => keepIds.has(id)),
    };
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(persisted));
    } catch {
      /* ignore */
    }
  }
}

function savePersisted() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(persisted));
  } catch {
    /* localStorage недоступен: останутся файл и скачивание */
  }
}

const fsSupported =
  typeof window !== 'undefined' &&
  typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

let folderHandle: any = null; // FileSystemDirectoryHandle
let state: Omit<Snapshot, 'actions' | 'syncedIds' | 'downloadedIds'> = {
  folder: fsSupported ? 'none' : 'unsupported',
  folderName: null,
  busy: false,
  message: null,
  undoable: null,
};
let snapshot: Snapshot = buildSnapshot();
const listeners = new Set<() => void>();

function buildSnapshot(): Snapshot {
  return {
    ...state,
    actions: persisted.actions,
    syncedIds: new Set(persisted.syncedIds),
    downloadedIds: new Set(persisted.downloadedIds),
  };
}

function emit() {
  snapshot = buildSnapshot();
  listeners.forEach((l) => l());
}

function setState(patch: Partial<typeof state>) {
  state = { ...state, ...patch };
  emit();
}

function setPersisted(next: Persisted) {
  persisted = next;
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

/* ---------- IndexedDB для хэндла папки ---------- */

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGet(): Promise<any> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const r = db.transaction(DB_STORE).objectStore(DB_STORE).get(DB_KEY);
      r.onsuccess = () => resolve(r.result ?? null);
      r.onerror = () => reject(r.error);
    });
  } catch {
    return null;
  }
}

async function dbPut(handle: any): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(handle, DB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------- файл в папке проекта ---------- */

async function readFolderActions(dir: any): Promise<ConfirmAction[]> {
  try {
    const inbox = await dir.getDirectoryHandle(FILE_DIR);
    const fh = await inbox.getFileHandle(FILE_NAME);
    const text = await (await fh.getFile()).text();
    return parseConfirmations(JSON.parse(text)).actions;
  } catch {
    return [];
  }
}

async function isProjectFolder(dir: any): Promise<boolean> {
  try {
    const fh = await dir.getFileHandle('package.json');
    const pkg = JSON.parse(await (await fh.getFile()).text());
    return pkg?.name === 'bots-map';
  } catch {
    return false;
  }
}

async function ensurePermission(handle: any, request: boolean): Promise<boolean> {
  const opts = { mode: 'readwrite' };
  try {
    if ((await handle.queryPermission?.(opts)) === 'granted') return true;
    if (!request) return false;
    return (await handle.requestPermission?.(opts)) === 'granted';
  } catch {
    return false;
  }
}

/** Записать действия в inbox/confirmations.json (объединяя с тем, что уже в файле). */
async function writeFolderFile(dir: any): Promise<void> {
  const inbox = await dir.getDirectoryHandle(FILE_DIR, { create: true });
  const existing = await readFolderActions(dir);
  const removed = new Set(persisted.removedIds);
  const candidates = mergeActions(existing, persisted.actions).filter((a) => !removed.has(a.id));
  const ok = new Set(applyActions(baseNotes, candidates).applied.map((x) => x.action.id));
  const merged = candidates.filter((a) => ok.has(a.id));
  const body: ConfirmationsFile = { version: 1, actions: merged };
  const fh = await inbox.getFileHandle(FILE_NAME, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(body, null, 2) + '\n');
  await w.close();
  // проверка: читаем обратно
  const back = await readFolderActions(dir);
  const ids = new Set(back.map((a) => a.id));
  for (const a of persisted.actions) {
    if (!ids.has(a.id)) throw new Error('файл записан, но проверка чтением не сошлась');
  }
}

/* ---------- публичные действия ---------- */

export async function initConfirmations(): Promise<void> {
  if (!fsSupported) return;
  const handle = await dbGet();
  if (!handle) return;
  folderHandle = handle;
  const granted = await ensurePermission(handle, false);
  setState({ folder: granted ? 'granted' : 'prompt', folderName: handle.name ?? null });
  if (granted) {
    // тихо подтягиваем действия из файла (например, после очистки localStorage)
    const fromFile = await readFolderActions(handle);
    const all = mergeActions(persisted.actions, fromFile);
    const ok = new Set(applyActions(baseNotes, all).applied.map((x) => x.action.id));
    const merged = all.filter((a) => ok.has(a.id));
    if (merged.length !== persisted.actions.length) {
      setPersisted({
        ...persisted,
        actions: merged,
        syncedIds: [...new Set([...persisted.syncedIds, ...fromFile.map((a) => a.id)])],
      });
    }
  }
}

/** Записать накопленное в папку проекта. Вызывать из обработчика клика (нужен жест пользователя для запроса прав). */
export async function flushToFolder(): Promise<boolean> {
  if (!folderHandle) return false;
  setState({ busy: true });
  try {
    const ok = await ensurePermission(folderHandle, true);
    if (!ok) {
      setState({
        busy: false,
        folder: 'denied',
        message: { kind: 'error', text: 'Нет доступа к папке проекта. Нажми «Записать в папку» и разреши запись.' },
      });
      return false;
    }
    await writeFolderFile(folderHandle);
    setPersisted({
      ...persisted,
      syncedIds: persisted.actions.map((a) => a.id),
      removedIds: [],
    });
    setState({ busy: false, folder: 'granted', message: { kind: 'ok', text: 'Подтверждения записаны в папку проекта.' } });
    return true;
  } catch (e) {
    setState({
      busy: false,
      message: { kind: 'error', text: `Не удалось записать файл: ${(e as Error).message}` },
    });
    return false;
  }
}

/** Один раз выбрать папку проекта (D:\Progect\Bots Map). */
export async function connectFolder(): Promise<void> {
  if (!fsSupported) return;
  try {
    const handle = await (window as any).showDirectoryPicker({ id: 'bots-map-project', mode: 'readwrite' });
    if (!(await isProjectFolder(handle))) {
      setState({
        message: { kind: 'error', text: 'Это не папка проекта: в ней нет package.json с именем bots-map. Выбери «Bots Map».' },
      });
      return;
    }
    await dbPut(handle);
    folderHandle = handle;
    setState({ folder: 'granted', folderName: handle.name ?? null, message: null });
    await flushToFolder();
  } catch (e) {
    if ((e as Error).name !== 'AbortError') {
      setState({ message: { kind: 'error', text: `Не удалось выбрать папку: ${(e as Error).message}` } });
    }
  }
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

/** Нажатие кнопки. Сразу в localStorage, затем (если папка подключена) в файл. */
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
  setPersisted({ ...persisted, actions: [...persisted.actions, action] });
  setState({ undoable: action, message: null });
  if (folderHandle) void flushToFolder();
  return action;
}

export function dismissUndo(): void {
  if (state.undoable) setState({ undoable: null });
}

/** Отменить нажатие (пока оно не применено рутиной). */
export function undoAction(id: string): void {
  const wasSynced = persisted.syncedIds.includes(id);
  setPersisted({
    ...persisted,
    actions: persisted.actions.filter((a) => a.id !== id),
    syncedIds: persisted.syncedIds.filter((x) => x !== id),
    downloadedIds: persisted.downloadedIds.filter((x) => x !== id),
    removedIds: wasSynced ? [...persisted.removedIds, id] : persisted.removedIds,
  });
  setState({ undoable: null });
  if (wasSynced && folderHandle) void flushToFolder();
}

/** Запасной путь: скачать файл подтверждений в «Загрузки». */
export function downloadConfirmations(): void {
  const body: ConfirmationsFile = { version: 1, actions: persisted.actions };
  const blob = new Blob([JSON.stringify(body, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = DOWNLOAD_NAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  setPersisted({
    ...persisted,
    downloadedIds: [...new Set([...persisted.downloadedIds, ...persisted.actions.map((a) => a.id)])],
  });
  setState({ message: { kind: 'ok', text: `Файл ${DOWNLOAD_NAME} скачан в «Загрузки».` } });
}

export function clearMessage(): void {
  if (state.message) setState({ message: null });
}

/* ---------- хук: замечания с учётом нажатий ---------- */

export interface EffectiveNotes {
  notes: Note[];
  /** id замечаний, чьё состояние изменено нажатием, ещё не внесённым в notes.json */
  pendingNoteIds: ReadonlySet<string>;
  snapshot: Snapshot;
  /** сколько нажатий ещё не доставлено ни в файл, ни в «Загрузки» */
  undelivered: number;
}

export function useNotes(): EffectiveNotes {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => {
    const res = applyActions(baseNotes, snap.actions);
    const pending = new Set(res.applied.map((x) => x.noteId));
    const undelivered = snap.actions.filter(
      (a) => !snap.syncedIds.has(a.id) && !snap.downloadedIds.has(a.id),
    ).length;
    return { notes: res.notes, pendingNoteIds: pending, snapshot: snap, undelivered };
  }, [snap]);
}
