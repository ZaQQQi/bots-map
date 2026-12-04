/** Состояние десктоп-приложения: PIN, папка проекта, сохранение в git, обновление из git. */
import { useSyncExternalStore } from 'react';
import { desktopInvoke, errorText, isDesktop, type GitOutcome, type PinStatus } from './desktop';
import { loadDesktopData } from './boot';
import { discardAll, getSnapshot, reconcileWithData } from './confirmations';

export interface SessionState {
  desktop: boolean;
  /** статус PIN и папки проекта */
  pin: PinStatus | null;
  /** идёт операция */
  busy: null | 'save' | 'refresh' | 'pin';
  message: { kind: 'ok' | 'error' | 'warn'; text: string; details: string[] } | null;
  /** счётчик перечитываний данных: меняется после «Обновить» */
  dataVersion: number;
}

let state: SessionState = {
  desktop: isDesktop(),
  pin: null,
  busy: null,
  message: null,
  dataVersion: 0,
};
const listeners = new Set<() => void>();

function set(patch: Partial<SessionState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useSession(): SessionState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export function clearSessionMessage() {
  if (state.message) set({ message: null });
}

export async function refreshPinStatus(): Promise<PinStatus | null> {
  if (!isDesktop()) return null;
  try {
    const pin = await desktopInvoke<PinStatus>('pin_status');
    set({ pin });
    return pin;
  } catch (e) {
    set({ message: { kind: 'error', text: errorText(e), details: [] } });
    return null;
  }
}

async function pinCall(cmd: string, args: Record<string, unknown>): Promise<string | null> {
  set({ busy: 'pin' });
  try {
    const pin = await desktopInvoke<PinStatus>(cmd, args);
    set({ pin, busy: null });
    return null;
  } catch (e) {
    set({ busy: null });
    await refreshPinStatus();
    return errorText(e);
  }
}

export const setupPin = (pin: string) => pinCall('pin_setup', { pin });
export const unlockPin = (pin: string) => pinCall('pin_unlock', { pin });
export const changePin = (oldPin: string, newPin: string) => pinCall('pin_change', { oldPin, newPin });

export async function lockPin(): Promise<void> {
  try {
    await desktopInvoke('pin_lock');
  } catch {
    /* ignore */
  }
  await refreshPinStatus();
}

/** Записать несохранённые нажатия в notes.json, пересобрать dist, commit и push. */
export async function saveToGit(): Promise<void> {
  const actions = getSnapshot().actions;
  if (actions.length === 0) return;
  set({ busy: 'save', message: null });
  try {
    const out = await desktopInvoke<GitOutcome>('save_notes_and_publish', {
      actionsJson: JSON.stringify({ version: 1, actions }),
    });
    // данные на диске изменились: перечитываем и убираем записанные нажатия из локального списка
    await loadDesktopData();
    reconcileWithData();
    set({
      busy: null,
      dataVersion: state.dataVersion + 1,
      message: { kind: out.ok ? 'ok' : 'warn', text: out.message, details: out.details },
    });
  } catch (e) {
    set({ busy: null, message: { kind: 'error', text: errorText(e), details: [] } });
  }
}

/** git pull --ff-only и перечитать данные с диска. */
export async function refreshFromGit(): Promise<void> {
  set({ busy: 'refresh', message: null });
  try {
    const out = await desktopInvoke<GitOutcome>('refresh_from_git');
    const err = await loadDesktopData();
    reconcileWithData();
    set({
      busy: null,
      dataVersion: state.dataVersion + 1,
      message: err
        ? { kind: 'error', text: `Данные не перечитались: ${err}`, details: out.details }
        : { kind: out.ok ? 'ok' : 'warn', text: out.message, details: out.details },
    });
  } catch (e) {
    set({ busy: null, message: { kind: 'error', text: errorText(e), details: [] } });
  }
}

export function discardPending(): void {
  discardAll();
}
