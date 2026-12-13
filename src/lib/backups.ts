import configRaw from '../data/backup-config.json';
import indexRaw from '../../backups/index.json';
import type { BackupConfig, BackupIndex, BackupIndexEntry } from '../types';

export let backupConfig = configRaw as BackupConfig;
export let backupIndex = indexRaw as BackupIndex;
export interface BackupSnapshot {
  config: BackupConfig;
  index: BackupIndex;
  error: string | null;
  status: string;
  changedFiles: string[];
  ahead: number;
}
let snapshot: BackupSnapshot = {
  config: backupConfig,
  index: backupIndex,
  error: null,
  status: '',
  changedFiles: [],
  ahead: 0,
};

const listeners = new Set<() => void>();

export function subscribeBackups(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyBackupsChanged() {
  snapshot = {
    config: backupConfig,
    index: backupIndex,
    error: snapshot.error,
    status: snapshot.status,
    changedFiles: snapshot.changedFiles,
    ahead: snapshot.ahead,
  };
  listeners.forEach((listener) => listener());
}

export function getBackupSnapshot(): BackupSnapshot {
  return snapshot;
}

export function setBackupError(error: string | null) {
  snapshot = { ...snapshot, error };
  listeners.forEach((listener) => listener());
}

export function setBackupStatus(status: string) {
  snapshot = { ...snapshot, status };
  listeners.forEach((listener) => listener());
}

export function setBackupGitState(changedFiles: string[], ahead: number) {
  snapshot = { ...snapshot, changedFiles, ahead };
  listeners.forEach((listener) => listener());
}

export function setBackupConfig(next: BackupConfig) {
  backupConfig = next;
  notifyBackupsChanged();
}

export function setBackupIndex(next: BackupIndex) {
  backupIndex = next;
  notifyBackupsChanged();
}

export function parseBackupConfig(raw: string | null | undefined): BackupConfig | null {
  if (!raw?.trim()) return null;
  const parsed = JSON.parse(raw) as BackupConfig & { lastRunAt?: string | null };
  const { lastRunAt, ...current } = parsed;
  return {
    ...current,
    lastScheduledRunAt: parsed.lastScheduledRunAt ?? lastRunAt ?? null,
    lastManualRunAt: parsed.lastManualRunAt ?? null,
  };
}

export function parseBackupIndex(raw: string | null | undefined): BackupIndex | null {
  if (!raw?.trim()) return null;
  return JSON.parse(raw) as BackupIndex;
}

export function setBackupData(config: BackupConfig | null, index: BackupIndex | null) {
  if (config) backupConfig = config;
  if (index) backupIndex = index;
  snapshot = {
    ...snapshot,
    config: backupConfig,
    index: backupIndex,
    error: null,
  };
  notifyBackupsChanged();
}

export function replaceBackupEntries(entries: BackupIndexEntry[]) {
  backupIndex = { backups: entries };
  notifyBackupsChanged();
}
