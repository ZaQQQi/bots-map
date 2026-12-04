/** Загрузка данных до первого рендера. Веб: данные вшиты в файл. Десктоп: читаются с диска. */
import { desktopInvoke, isDesktop } from './desktop';
import { setBotsData } from './data';
import { setJournalData } from './journal';
import type { BotsData, Note, NotesFile, Report, ReportsFile } from '../types';

export interface BootResult {
  desktop: boolean;
  /** ошибка чтения данных с диска (десктоп) */
  dataError: string | null;
}

export async function loadDesktopData(): Promise<string | null> {
  try {
    const d = await desktopInvoke<{ bots: string; notes: string; reports: string }>('read_project_data');
    const bots = JSON.parse(d.bots) as BotsData;
    const notes = (JSON.parse(d.notes) as NotesFile).notes as Note[];
    const reports = (JSON.parse(d.reports) as ReportsFile).reports as Report[];
    setBotsData(bots);
    setJournalData(notes, reports);
    return null;
  } catch (e) {
    return typeof e === 'string' ? e : (e as Error).message;
  }
}

export async function boot(): Promise<BootResult> {
  // До ввода PIN команды чтения данных закрыты, поэтому данные с диска читаются после входа (DesktopGate)
  return { desktop: isDesktop(), dataError: null };
}
