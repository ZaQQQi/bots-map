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
}
let snapshot: BackupSnapshot = { config: backupConfig, index: backupIndex, error: null, status: '' };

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
  return JSON.parse(raw) as BackupConfig;
}

export function parseBackupIndex(raw: string | null | undefined): BackupIndex | null {
  if (!raw?.trim()) return null;
  return JSON.parse(raw) as BackupIndex;
}

export function setBackupData(config: BackupConfig | null, index: BackupIndex | null) {
  if (config) backupConfig = config;
  if (index) backupIndex = index;
  snapshot = { config: backupConfig, index: backupIndex, error: null, status: snapshot.status };
  notifyBackupsChanged();
}

export function replaceBackupEntries(entries: BackupIndexEntry[]) {
  backupIndex = { backups: entries };
  notifyBackupsChanged();
}
