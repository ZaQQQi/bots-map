/** Загрузка данных до первого рендера. Веб: данные вшиты в файл. Десктоп: читаются с диска. */
import { desktopInvoke, isDesktop } from './desktop';
import { setBotsData } from './data';
import { setJournalData } from './journal';
import { setSkillsData } from './skills';
import { parseBackupConfig, parseBackupIndex, setBackupData, setBackupError, setBackupGitState } from './backups';
import type { BotsData, Note, NotesFile, Report, ReportsFile, SkillsFile } from '../types';

export interface BootResult {
  desktop: boolean;
  /** ошибка чтения данных с диска (десктоп) */
  dataError: string | null;
}

export async function loadDesktopData(): Promise<string | null> {
  try {
    const d = await desktopInvoke<{
      bots: string;
      notes: string;
      reports: string;
      skills: string | null;
      backupConfig: string | null;
      backupIndex: string | null;
      backupChanges: string[];
      backupAhead: number;
    }>('read_project_data');
    const bots = JSON.parse(d.bots) as BotsData;
    const notes = (JSON.parse(d.notes) as NotesFile).notes as Note[];
    const reports = (JSON.parse(d.reports) as ReportsFile).reports as Report[];
    setBotsData(bots);
    setJournalData(notes, reports);
    if (typeof d.skills === 'string' && d.skills.trim()) {
      try {
        setSkillsData(JSON.parse(d.skills) as SkillsFile);
      } catch (e) {
        return `Не удалось прочитать skills.json: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
    try {
      setBackupData(parseBackupConfig(d.backupConfig), parseBackupIndex(d.backupIndex));
      setBackupGitState(d.backupChanges, d.backupAhead);
    } catch (e) {
      setBackupError(`Не удалось прочитать настройки резервирования: ${e instanceof Error ? e.message : String(e)}`);
    }
    return null;
  } catch (e) {
    return typeof e === 'string' ? e : (e as Error).message;
  }
}

export async function boot(): Promise<BootResult> {
  // До ввода PIN команды чтения данных закрыты, поэтому данные с диска читаются после входа (DesktopGate)
  return { desktop: isDesktop(), dataError: null };
}
