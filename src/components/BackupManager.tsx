import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Copy, Download, FolderOpen, Package, Save } from 'lucide-react';
import { findSecret } from '../../scripts/secret-scan.mjs';
import { createAllBotsPackage, createBotPackage } from '../lib/botPackage';
import {
  getBackupSnapshot,
  parseBackupConfig,
  parseBackupIndex,
  setBackupData,
  setBackupGitState,
  setBackupStatus,
  subscribeBackups,
} from '../lib/backups';
import { desktopInvoke, isDesktop, type GitOutcome } from '../lib/desktop';
import { lastDueDeadline, shouldRunSchedule } from '../lib/backupSchedule.mjs';
import { skillsData } from '../lib/skills';
import { useSession } from '../lib/desktopSession';
import type { BackupConfig, BackupDay, BackupIndex, BackupTrigger, SkillsBot } from '../types';

const bundledBackupMarkdown = import.meta.glob('../../backups/**/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;
const bundledBackupManifests = import.meta.glob('../../backups/*/manifest.json', {
  eager: true,
  import: 'default',
}) as Record<string, BackupManifest>;

const DAYS: { id: BackupDay; label: string }[] = [
  { id: 'mon', label: 'Пн' },
  { id: 'tue', label: 'Вт' },
  { id: 'wed', label: 'Ср' },
  { id: 'thu', label: 'Чт' },
  { id: 'fri', label: 'Пт' },
  { id: 'sat', label: 'Сб' },
  { id: 'sun', label: 'Вс' },
];

function packageDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Minsk',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function getMinskTime(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Minsk',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const weekday = value('weekday').toLowerCase().slice(0, 3);
  const dayMap: Record<string, BackupDay> = {
    mon: 'mon', tue: 'tue', wed: 'wed', thu: 'thu', fri: 'fri', sat: 'sat', sun: 'sun',
  };
  const dateText = `${value('year')}-${value('month')}-${value('day')}`;
  const timeText = `${value('hour')}:${value('minute')}`;
  return {
    dateText,
    timeText,
    day: dayMap[weekday],
    createdAt: `${dateText}T${timeText}:${value('second')}+03:00`,
    folder: `${dateText}_${timeText.replace(':', '-')}`,
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // clipboard permission may be denied for file:// and Tauri webviews
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let success = false;
  try {
    success = document.execCommand('copy');
  } catch {
    success = false;
  }
  textarea.remove();
  return success;
}

function saveDownload(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function packageWarning(text: string): string | null {
  const found = findSecret(text);
  return found
    ? `Пакет не скопирован: проверка нашла возможный секрет (${found.description}).`
    : null;
}

let backupInProgress = false;

export function isBackupInProgress(): boolean {
  return backupInProgress;
}

async function refreshBackupGitState() {
  const state = await desktopInvoke<{ changedFiles: string[]; ahead: number }>('backup_git_state');
  setBackupGitState(state.changedFiles, state.ahead);
  return state;
}

async function reloadBackupData() {
  const data = await desktopInvoke<{
    backupConfig: string | null;
    backupIndex: string | null;
    backupChanges: string[];
    backupAhead: number;
  }>('read_project_data');
  setBackupData(parseBackupConfig(data.backupConfig), parseBackupIndex(data.backupIndex));
  setBackupGitState(data.backupChanges, data.backupAhead);
}

async function saveBackup(trigger: BackupTrigger, bots: SkillsBot[]): Promise<string> {
  if (!isDesktop()) throw new Error('Создание резервных копий доступно только в десктопе.');
  if (backupInProgress) throw new Error('Создание другой резервной копии уже выполняется.');
  if (bots.length === 0) throw new Error('Выбери хотя бы одного бота для копии.');
  const gitState = await refreshBackupGitState();
  if (gitState.changedFiles.length) {
    throw new Error(`Незавершённые изменения резервной копии:\n${gitState.changedFiles.join('\n')}`);
  }
  const now = new Date();
  const minsk = getMinskTime(now);
  if (getBackupSnapshot().index.backups.some((entry) => entry.folder === minsk.folder)) {
    throw new Error('Копия за эту минуту уже есть. Подожди до следующей минуты.');
  }
  const date = packageDate(now);
  const library = skillsData.skillsLibrary ?? [];
  const updatedAt = skillsData.meta?.updatedAt ?? '';
  const packages = bots.map((bot) => ({
    id: bot.id,
    name: bot.profile?.name ?? bot.id,
    file: `bot-${bot.id}.md`,
    markdown: createBotPackage(bot, library, date, updatedAt, skillsData.labels),
  }));
  const allText = packages.map((bot) => bot.markdown).join('\n---\n\n');
  const warning = packageWarning([...packages.map((item) => item.markdown), allText].join('\n'));
  if (warning) throw new Error(warning);
  const input = {
    folder: minsk.folder,
    createdAt: minsk.createdAt,
    trigger,
    dataUpdatedAt: updatedAt,
    bots: packages,
    allBotsText: allText,
  };
  backupInProgress = true;
  setBackupStatus(trigger === 'schedule' ? 'Создаю резервную копию по расписанию…' : 'Создаю резервную копию…');
  try {
    const result = await desktopInvoke<{
      outcome: GitOutcome;
      config: string;
      index: string;
    }>('create_backup', { inputJson: JSON.stringify(input) });
    const updatedConfig = parseBackupConfig(result.config);
    const updatedIndex = JSON.parse(result.index) as BackupIndex;
    setBackupData(updatedConfig, updatedIndex);
    const resultText = result.outcome.ok
      ? result.outcome.message
      : `${result.outcome.message} ${result.outcome.details.join(' ')}`;
    setBackupStatus(resultText);
    await refreshBackupGitState();
    return resultText;
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    setBackupStatus(error);
    throw e;
  } finally {
    backupInProgress = false;
  }
}

function PackageAction({
  bot,
  library,
  dataUpdatedAt,
}: {
  bot: SkillsBot;
  library: typeof skillsData.skillsLibrary;
  dataUpdatedAt: string;
}) {
  const [message, setMessage] = useState('');
  const date = packageDate();
  const text = createBotPackage(bot, library, date, dataUpdatedAt, skillsData.labels);
  const filename = `bot-${bot.id}-${date}.md`;
  return (
    <div className="skills-package-actions">
      <button
        type="button"
        className="skills-copy"
        onClick={async () => {
          const warning = packageWarning(text);
          if (warning) {
            setMessage(warning);
            return;
          }
          const copied = await copyText(text);
          setMessage(copied ? `Пакет бота ${bot.profile?.name ?? bot.id} скопирован` : 'Не удалось скопировать пакет.');
        }}
      >
        <Package size={14} /> Упаковать бота
      </button>
      {isDesktop() && (
        <button
          type="button"
          className="skills-copy"
          onClick={() => {
            const warning = packageWarning(text);
            if (warning) {
              setMessage(warning);
              return;
            }
            saveDownload(filename, text);
            setMessage(`Сохранён файл ${filename}`);
          }}
        >
          <Download size={14} /> Скачать .md
        </button>
      )}
      {message && <span className="skills-package-message" role="status">{message}</span>}
    </div>
  );
}

export function AllBotsPackageButton() {
  const [message, setMessage] = useState('');
  const bots = skillsData.bots ?? [];
  const date = packageDate();
  const text = createAllBotsPackage(bots, skillsData.skillsLibrary ?? [], date, skillsData.meta?.updatedAt ?? '', skillsData.labels);
  return (
    <div className="skills-package-actions">
      <button
        type="button"
        className="skills-copy"
        onClick={async () => {
          const warning = packageWarning(text);
          if (warning) {
            setMessage(warning);
            return;
          }
          const copied = await copyText(text);
          if (isDesktop()) saveDownload(`bots-all-${date}.md`, text);
          setMessage(copied
            ? (isDesktop() ? 'Пакет всех ботов скопирован и скачан.' : 'Пакет всех ботов скопирован')
            : (isDesktop() ? 'Не удалось скопировать пакет; файл скачан.' : 'Не удалось скопировать общий пакет.'));
        }}
      >
        <Package size={14} /> Упаковать всех ботов
      </button>
      {message && <span className="skills-package-message" role="status">{message}</span>}
    </div>
  );
}

interface BackupManifest {
  bots: { id: string; name: string; file: string }[];
}

function BackupEntry({ entry }: { entry: BackupIndex['backups'][number] }) {
  const session = useSession();
  const [manifest, setManifest] = useState<BackupManifest | null>(null);
  const [preview, setPreview] = useState<{ file: string; text: string } | null>(null);
  const [error, setError] = useState('');
  const root = session.pin?.projectDir || 'D:\\Progect\\Bots Map';
  const manifestKey = Object.keys(bundledBackupManifests)
    .find((key) => key.endsWith(`/backups/${entry.folder}/manifest.json`));
  const files = [
    ...(manifest?.bots ?? []).map((bot) => ({ name: bot.file, path: `backups/${entry.folder}/${bot.file}` })),
    { name: 'all-bots.md', path: `backups/${entry.folder}/all-bots.md` },
  ];

  const openFile = async (path: string) => {
    try {
      const text = isDesktop()
        ? await desktopInvoke<string>('read_backup_file', { file: path })
        : Object.entries(bundledBackupMarkdown).find(([key]) => key.endsWith(`/${path}`))?.[1];
      if (text === undefined) throw new Error('Файл этой копии отсутствует в веб-сборке.');
      setPreview({ file: path.split('/').pop() ?? path, text });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const copyFile = async (path: string) => {
    try {
      const text = isDesktop()
        ? await desktopInvoke<string>('read_backup_file', { file: path })
        : Object.entries(bundledBackupMarkdown).find(([key]) => key.endsWith(`/${path}`))?.[1];
      if (text === undefined) throw new Error('Файл этой копии отсутствует в веб-сборке.');
      const warning = packageWarning(text);
      if (warning) {
        setError(warning);
        return;
      }
      setError(await copyText(text) ? 'Файл скопирован.' : 'Не удалось скопировать файл.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    if (isDesktop()) {
      if (!session.pin?.unlocked) return;
      void desktopInvoke<string>('read_backup_file', { file: `backups/${entry.folder}/manifest.json` })
        .then((text) => setManifest(JSON.parse(text) as BackupManifest))
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    } else if (manifestKey) {
      setManifest(bundledBackupManifests[manifestKey]);
    }
  }, [entry.folder, manifestKey, session.pin?.unlocked]);

  return (
    <details className="skills-backup-entry">
      <summary>
        <strong>{entry.createdAt}</strong>
        <span>{entry.trigger === 'schedule' ? 'По расписанию' : 'Вручную'}</span>
        <span>{entry.botCount} ботов</span>
      </summary>
      <div className="skills-backup-entry-body">
        <p className="skills-muted">Папка: {root}\\backups\\{entry.folder}\\</p>
        {files.map((file) => (
          <div className="skills-backup-file" key={file.path}>
            <code>{file.name}</code>
            <button type="button" className="skills-copy" onClick={() => void copyFile(file.path)}>
              <Copy size={14} /> Копировать
            </button>
            <button type="button" className="skills-copy" onClick={() => void openFile(file.path)}>
              <FolderOpen size={14} /> Открыть
            </button>
          </div>
        ))}
        {error && <p className="skills-error" role="alert">{error}</p>}
        {preview && (
          <div className="skills-backup-preview">
            <div className="skills-code-head">
              <strong>{preview.file}</strong>
              <button type="button" className="skills-copy" onClick={async () => {
                const warning = packageWarning(preview.text);
                if (warning) {
                  setError(warning);
                  return;
                }
                setError(await copyText(preview.text) ? 'Файл скопирован.' : 'Не удалось скопировать файл.');
              }}>
                <Copy size={14} /> Копировать текст
              </button>
              <button type="button" className="skills-copy" onClick={() => setPreview(null)}>Закрыть</button>
            </div>
            <pre>{preview.text}</pre>
          </div>
        )}
      </div>
    </details>
  );
}

function BackupManager() {
  const session = useSession();
  const snapshot = useSyncExternalStore(subscribeBackups, getBackupSnapshot, getBackupSnapshot);
  const [draft, setDraft] = useState<BackupConfig>(snapshot.config);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const desktop = session.desktop;
  const unlocked = !!session.pin?.unlocked;
  const allBots = skillsData.bots ?? [];
  const chosenBots = draft.bots === 'all'
    ? allBots
    : allBots.filter((bot) => draft.bots.includes(bot.id));

  useEffect(() => setDraft(snapshot.config), [snapshot.config]);
  useEffect(() => {
    if (desktop && unlocked) {
      void refreshBackupGitState().catch((e: unknown) => {
        setBackupStatus(e instanceof Error ? e.message : String(e));
      });
    }
  }, [desktop, unlocked]);

  const create = async (trigger: BackupTrigger, bots: SkillsBot[]) => {
    if (!desktop || !unlocked || busy) return;
    setBusy(true);
    try {
      setMessage(await saveBackup(trigger, bots));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const updateDay = (day: BackupDay, checked: boolean) => {
    setDraft((current) => ({
      ...current,
      days: checked
        ? [...current.days, day]
        : current.days.filter((item) => item !== day),
    }));
  };

  const updateBotSelection = (id: string, checked: boolean) => {
    const selected = draft.bots === 'all'
      ? allBots.map((bot) => bot.id)
      : [...draft.bots];
    const next = checked ? [...selected, id] : selected.filter((item) => item !== id);
    setDraft((current) => ({ ...current, bots: next }));
  };

  const saveConfig = async () => {
    if (!desktop || !unlocked || busy) return;
    setBusy(true);
    setMessage('Сохраняю настройки резервных копий…');
    try {
      const outcome = await desktopInvoke<GitOutcome>('save_backup_config', {
        configJson: JSON.stringify(draft),
      });
      await reloadBackupData();
      await refreshBackupGitState();
      setMessage(outcome.message);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runGitRecovery = async (command: 'recover_backup_changes' | 'discard_backup_changes' | 'retry_backup_push') => {
    if (!desktop || !unlocked || busy) return;
    setBusy(true);
    setMessage(command === 'recover_backup_changes'
      ? 'Проверяю и сохраняю незавершённую копию…'
      : command === 'discard_backup_changes'
        ? 'Откатываю незавершённые изменения…'
        : 'Отправляю локальную копию…');
    try {
      const outcome = await desktopInvoke<GitOutcome>(command);
      setMessage(`${outcome.message}${outcome.details.length ? ` ${outcome.details.join(' ')}` : ''}`);
      await reloadBackupData();
      await refreshBackupGitState();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
      await refreshBackupGitState();
    } finally {
      setBusy(false);
    }
  };

  const root = session.pin?.projectDir || 'D:\\Progect\\Bots Map';
  return (
    <section className="skills-backups" aria-label="Резервные копии">
      <div className="skills-library-head">
        <div>
          <h3>Резервные копии</h3>
          <p className="skills-muted">
            Папка: {root}\\backups\\. Еженедельная рутина эти настройки и копии не меняет — только читает.
          </p>
        </div>
        {!desktop && <span className="skills-muted">Запись копий доступна в десктопе после ввода PIN.</span>}
      </div>
      {snapshot.error && <p className="skills-error" role="alert">{snapshot.error}</p>}
      {snapshot.changedFiles.length > 0 && (
        <div className="skills-error" role="alert">
          <strong>Незавершённые изменения резервных копий. Выбери действие:</strong>
          <ul>{snapshot.changedFiles.map((file) => <li key={file}><code>{file}</code></li>)}</ul>
          <div className="skills-backup-actions">
            <button type="button" className="skills-copy" disabled={busy || !desktop || !unlocked} onClick={() => void runGitRecovery('recover_backup_changes')}>
              <Save size={14} /> Дозакоммитить
            </button>
            <button type="button" className="skills-copy" disabled={busy || !desktop || !unlocked} onClick={() => void runGitRecovery('discard_backup_changes')}>
              Откатить
            </button>
          </div>
        </div>
      )}
      {snapshot.ahead > 0 && (
        <div className="skills-backup-message" role="status">
          <span>Локальная ветка содержит {snapshot.ahead} непереданных коммит(а).</span>
          <button type="button" className="skills-copy" disabled={busy || !desktop || !unlocked} onClick={() => void runGitRecovery('retry_backup_push')}>
            Отправить ещё раз
          </button>
        </div>
      )}
      <p className="skills-muted">
        Последняя по расписанию: {snapshot.config.lastScheduledRunAt ?? 'не было'}; вручную: {snapshot.config.lastManualRunAt ?? 'не было'}.
      </p>
      <fieldset disabled={!desktop || !unlocked || busy} className="skills-backup-settings">
        <label className="skills-backup-enabled">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))}
          />
          Резервировать по расписанию
        </label>
        <div className="skills-backup-setting-row">
          <span>Дни недели</span>
          <div className="skills-backup-days">
            {DAYS.map((day) => (
              <label key={day.id}>
                <input type="checkbox" checked={draft.days.includes(day.id)} onChange={(e) => updateDay(day.id, e.target.checked)} />
                {day.label}
              </label>
            ))}
          </div>
        </div>
        <label className="skills-backup-setting-row">
          Время (Минск)
          <input type="time" value={draft.time} onChange={(e) => setDraft((current) => ({ ...current, time: e.target.value }))} />
        </label>
        <label className="skills-backup-setting-row">
          Боты для копии
          <select
            value={draft.bots === 'all' ? 'all' : 'selected'}
            onChange={(e) => setDraft((current) => ({
              ...current,
              bots: e.target.value === 'all' ? 'all' : (current.bots === 'all' ? allBots.map((bot) => bot.id) : current.bots),
            }))}
          >
            <option value="all">Все боты</option>
            <option value="selected">Выбрать ботов</option>
          </select>
        </label>
        {draft.bots !== 'all' && (
          <div className="skills-backup-bot-list">
            {allBots.map((bot) => (
              <label key={bot.id}>
                <input type="checkbox" checked={draft.bots.includes(bot.id)} onChange={(e) => updateBotSelection(bot.id, e.target.checked)} />
                {bot.profile?.name ?? bot.id}
              </label>
            ))}
          </div>
        )}
        <label className="skills-backup-setting-row">
          Хранить копий
          <input
            type="number"
            min={1}
            max={100}
            value={draft.keep}
            onChange={(e) => setDraft((current) => ({ ...current, keep: Number(e.target.value) }))}
          />
        </label>
        <div className="skills-backup-actions">
          <button type="button" className="skills-copy" onClick={() => void saveConfig()} disabled={busy}>
            <Save size={14} /> Сохранить настройки
          </button>
          <button type="button" className="skills-copy" onClick={() => void create('manual', chosenBots)} disabled={busy || chosenBots.length === 0}>
            <Copy size={14} /> Сделать копию сейчас
          </button>
        </div>
      </fieldset>
      {(message || snapshot.status) && <p className="skills-backup-message" role="status">{message || snapshot.status}</p>}

      <div className="skills-backup-history">
        <h4>История копий</h4>
        {(snapshot.index.backups ?? []).length ? snapshot.index.backups.map((entry) => (
          <BackupEntry entry={entry} key={entry.folder} />
        )) : <p className="skills-muted">Копий пока нет.</p>}
      </div>
    </section>
  );
}

export function BackupScheduler() {
  const session = useSession();
  const allBots = skillsData.bots ?? [];
  const attemptedDeadlineRef = useRef<{ deadline: number; attemptedAt: number } | null>(null);
  const desktop = session.desktop;
  const unlocked = !!session.pin?.unlocked;
  useEffect(() => {
    if (!desktop || !unlocked) return;
    let active = true;
    const checkSchedule = async () => {
      if (!active || backupInProgress) return;
      const config = getBackupSnapshot().config;
      const now = Date.now();
      const deadline = config.enabled
        ? lastDueDeadline(config.days, config.time, now)
        : null;
      if (deadline === null) return;
      if (!shouldRunSchedule(config.lastScheduledRunAt, deadline)) return;
      const previousAttempt = attemptedDeadlineRef.current;
      if (previousAttempt && previousAttempt.deadline === deadline && now - previousAttempt.attemptedAt < 15 * 60_000) return;
      attemptedDeadlineRef.current = { deadline, attemptedAt: now };
      const bots = config.bots === 'all'
        ? allBots
        : allBots.filter((bot) => config.bots.includes(bot.id));
      try {
        await saveBackup('schedule', bots);
      } catch (error) {
        setBackupStatus(`Не удалось создать резервную копию: ${error instanceof Error ? error.message : String(error)}`);
      }
    };
    void checkSchedule();
    const timer = window.setInterval(() => void checkSchedule(), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [desktop, unlocked, allBots]);
  return null;
}

export function BotPackageActions({ bot }: { bot: SkillsBot }) {
  return (
    <PackageAction
      bot={bot}
      library={skillsData.skillsLibrary ?? []}
      dataUpdatedAt={skillsData.meta?.updatedAt ?? ''}
    />
  );
}

export { BackupManager };
