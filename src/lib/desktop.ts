/**
 * Мост к десктоп-приложению (Tauri 2). В веб-версии (file://) Tauri нет,
 * и все функции здесь не вызываются: проверяйте isDesktop().
 */

export interface DesktopData {
  bots: unknown;
  notes: unknown;
  reports: unknown;
  skills: unknown;
  backupConfig: unknown;
  backupIndex: unknown;
  /** путь к папке проекта, для показа в интерфейсе */
  projectDir: string;
}

export interface PinStatus {
  /** PIN уже задан */
  configured: boolean;
  /** PIN введён в этом запуске */
  unlocked: boolean;
  /** секунд до конца паузы после 5 неверных попыток, 0 — паузы нет */
  lockSeconds: number;
  /** сколько попыток осталось до паузы */
  attemptsLeft: number;
  /** найдена ли папка проекта */
  projectOk: boolean;
  projectDir: string;
  /** сообщение, если папка проекта не найдена */
  projectError: string | null;
}

export interface GitOutcome {
  ok: boolean;
  /** короткий итог по-русски */
  message: string;
  /** подробности (вывод git, список файлов) */
  details: string[];
  commit: string | null;
  pushed: boolean;
}

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

function getInvoke(): Invoke | null {
  const w = window as unknown as { __TAURI_INTERNALS__?: { invoke?: Invoke } };
  return w.__TAURI_INTERNALS__?.invoke ?? null;
}

export function isDesktop(): boolean {
  return getInvoke() !== null;
}

export async function desktopInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const inv = getInvoke();
  if (!inv) throw new Error('Это не десктоп-приложение');
  return inv<T>(cmd, args);
}

/** Ошибка из Rust приходит строкой */
export function errorText(e: unknown): string {
  if (typeof e === 'string') return e;
  if (e instanceof Error) return e.message;
  return String(e);
}
