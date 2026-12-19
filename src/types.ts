export type NodeState = 'active' | 'idle' | 'dormant';
export type NodeType = 'bot' | 'service';
export type EdgeKind = 'data' | 'task' | 'notify' | 'code' | 'infra' | 'hub';
export type EdgeStatus = 'active' | 'idle' | 'paused';
export type RoutineStatus = 'active' | 'paused' | 'unknown';
export type RoutineTrigger = 'cron' | 'webhook' | 'webhook+cron' | 'email';
export type SectionKind = 'graph' | 'routines';

export interface Category {
  id: string;
  label: string;
  color: string;
}

export interface Meta {
  title: string;
  subtitle: string;
  owner: string;
  generatedAt: string;
  /** Дата последнего обновления данных, YYYY-MM-DD */
  updatedAt: string;
  updatedBy: string;
  howToUpdate: string;
  notes: string[];
}

export interface Field {
  label: string;
  value: string;
  sensitive: boolean;
}

export interface BotNodeData {
  id: string;
  type: NodeType;
  category: string;
  title: string;
  subtitle: string;
  icon: string;
  /** Имя файла в src/assets/avatars/; если нет — рисуем icon. Только у ботов. */
  avatar?: string;
  /** id агента (бота) — адресат для рутины «Отправить на исправление». Только у ботов. */
  agentId?: string;
  state: NodeState;
  lastActivity?: string;
  lastActivityNote?: string;
  role: string;
  does?: string[];
  routines: string[];
  fields: Field[];
  /** Подсказка для схемы «Дорожки» */
  lane?: string;
}

export interface EdgeData {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: EdgeKind;
  status: EdgeStatus;
  /** Подсказка для схемы «Метро» */
  line?: string;
}

export interface LayoutLaneScheme {
  id: string;
  label: string;
  colorCategory: string;
  nodeIds?: string[];
}

export interface MetroLineScheme {
  id: string;
  label: string;
  colorCategory: string;
  edgeIds?: string[];
  nodeIds?: string[];
}

export interface LayoutClusterScheme {
  id: string;
  label: string;
  colorCategory: string;
  nodeIds?: string[];
}

export interface LayoutSchemes {
  lanes?: LayoutLaneScheme[];
  metroLines?: MetroLineScheme[];
  clusters?: LayoutClusterScheme[];
}

export interface RoutineWindow {
  from: string;
  to: string;
  count: number;
}

export interface Routine {
  id: string;
  botId: string;
  title: string;
  trigger: RoutineTrigger;
  cron: string | null;
  schedule: string;
  times: string[];
  window: RoutineWindow | null;
  status: RoutineStatus;
  pausedSince: string | null;
  lastRun: string | null;
  /** С какой даты рутина работает / включена (необязательно) */
  since?: string | null;
  /** Ожидаемый следующий запуск (необязательно) */
  nextRun?: string | null;
  note: string;
  fields: Field[];
}

export interface Section {
  id: string;
  title: string;
  icon: string;
  kind: SectionKind;
  tour: string | null;
  description: string;
  nodeIds: string[];
  layout: Record<string, { x: number; y: number }>;
}

export interface TourStep {
  nodeIds: string[];
  edgeIds: string[];
  caption: string;
}

export interface Tour {
  id: string;
  title: string;
  steps: TourStep[];
}

export interface BotsData {
  meta: Meta;
  categories: Category[];
  stateLabels: Record<NodeState, string>;
  routineStatusLabels: Record<RoutineStatus, string>;
  edgeKinds: Record<EdgeKind, string>;
  layoutSchemes?: LayoutSchemes;
  sections: Section[];
  nodes: BotNodeData[];
  edges: EdgeData[];
  routines: Routine[];
  tours: Tour[];
}

export interface SectionCounters {
  bots: number;
  botsActive: number;
  botsIdle: number;
  botsDormant: number;
  routinesActive: number;
  routinesPaused: number;
  routinesUnknown: number;
}

/* ===== Журнал обновлений: отчёты и замечания ===== */

export type NoteType = 'error' | 'suggestion' | 'improvement' | 'risk';
export type NoteSeverity = 'low' | 'medium' | 'high';
/** new — новое, in_progress — в работе, fixed — исправлено (ждёт подтверждения Di),
 *  confirmed — подтверждено Di (архив), dismissed — Di решил не исправлять (архив), rejected — старое «отклонено» */
export type NoteStatus = 'new' | 'sent' | 'in_progress' | 'fixed' | 'confirmed' | 'dismissed' | 'rejected';

export interface NoteReturn {
  /** Дата возврата в работу, YYYY-MM-DD */
  date: string;
  /** Комментарий Di: что не исправлено */
  comment: string;
  /** id действия из файла подтверждений (для защиты от повторного применения) */
  actionId?: string;
}

export interface NoteProposal {
  /** Текст варианта решения, 1–400 символов */
  text: string;
  /** Бот рекомендует этот вариант; не более одного на замечание */
  recommended?: boolean;
}

export interface Note {
  /** n-001, n-002 ... */
  id: string;
  /** Дата, когда замечание записано (YYYY-MM-DD) */
  date: string;
  /** Бот, к которому относится; null — замечание общее */
  botId: string | null;
  /** Рутина, к которой относится (необязательно); если задана, botId = её бот */
  routineId: string | null;
  type: NoteType;
  severity: NoteSeverity;
  status: NoteStatus;
  title: string;
  text: string;
  /** Дата, когда замечание исправлено (fixed, confirmed) или отклонено (rejected); null у новых и «в работе» */
  resolvedAt: string | null;
  /** Что именно сделано для исправления (необязательно) */
  fixNote?: string;
  /** Варианты решения, предложенные ботом */
  proposals?: NoteProposal[];
  /** Номера вариантов, выбранных Di при отправке на исправление */
  chosenProposals?: number[];
  /** Дата подтверждения Di; только у confirmed */
  confirmedAt?: string | null;
  /** Возвраты «Не исправлено, вернуть» с комментариями */
  returns?: NoteReturn[];
  /** id применённых действий подтверждения (служебное поле, не править руками) */
  appliedActions?: string[];
  /** Когда Di отправил на исправление (ISO-время с поясом). Ставит десктоп-приложение */
  sentAt?: string | null;
  /** Когда рутина передачи отправила замечание боту (ISO-время). Ставит только эта рутина */
  dispatchedAt?: string | null;
  /** Комментарий Di к отправке на исправление (необязательно) */
  fixRequest?: string;
  /** Когда Di нажал «Не исправлять» (ISO-время с поясом). Только у dismissed */
  dismissedAt?: string | null;
  /** Причина, почему исправлять не надо (необязательно) */
  dismissReason?: string;
}

export interface NotesFile {
  notes: Note[];
}

export type ReportKind = 'initial' | 'weekly';

export type ReportChangeType =
  | 'bot_added'
  | 'bot_removed'
  | 'bot_state'
  | 'routine_added'
  | 'routine_removed'
  | 'routine_paused'
  | 'routine_resumed'
  | 'schedule_changed'
  | 'link_changed'
  | 'other';

export interface ReportChange {
  type: ReportChangeType;
  botId?: string | null;
  routineId?: string | null;
  /** Короткий заголовок: что именно изменилось */
  title: string;
  /** Подробность одной-двумя фразами */
  text: string;
}

export interface ReportTotals {
  bots: number;
  botsActive: number;
  botsIdle: number;
  botsDormant: number;
  routinesActive: number;
  routinesPaused: number;
  routinesUnknown: number;
  /** Замечаний в статусах «новое» и «в работе» на дату отчёта */
  notesOpen: number;
}

export interface ReportSpendItem {
  botId?: string | null;
  label: string;
  /** Доля расхода, 0–100 */
  percent: number;
}

export interface ReportSpend {
  periodLabel: string;
  items: ReportSpendItem[];
  note: string;
}

export interface Report {
  /** Совпадает с date */
  id: string;
  date: string;
  kind: ReportKind;
  periodFrom: string;
  periodTo: string;
  title: string;
  summary: string;
  totals: ReportTotals;
  highlights: string[];
  changes: ReportChange[];
  spend: ReportSpend | null;
  notesOpened: string[];
  /** Исправлено за период */
  notesResolved: string[];
  /** Подтверждено Di за период (необязательно) */
  notesConfirmed?: string[];
}

export interface ReportsFile {
  reports: Report[];
}

export type UsagePct = number | string;

export interface UsageBot {
  bot: string;
  pct: UsagePct;
  chats?: UsagePct;
  bot2bot?: UsagePct;
  routines?: UsagePct;
}

export interface UsageRoutine {
  routine: string;
  bot?: string;
  pct: UsagePct;
}

export interface UsageWeek {
  week: string;
  takenAt: string;
  resetAt: string;
  limitUsedPct: number | null;
  grokBotUsedPct: number | null;
  sharedWithCursor: boolean;
  creditsLeftUsd: number;
  byDayUtc: Record<string, UsagePct>;
  byBot: UsageBot[];
  byRoutine: UsageRoutine[];
  notFromRoutinePct: UsagePct;
  byActivity?: { chats?: UsagePct; routines?: UsagePct; bot2bot?: UsagePct };
  note: string;
}

export interface UsageFile {
  weeks: UsageWeek[];
}

/* ===== Резерв навыков, рутин и скриптов ботов ===== */

export type SkillsBotState = 'active' | 'idle' | 'dormant' | 'unknown';
export type SkillsRoutineStatus = 'active' | 'paused' | 'unknown';
export type SkillsScriptStatus =
  | 'running'
  | 'stopped'
  | 'manual'
  | 'scheduled'
  | 'oneoff'
  | 'tool'
  | 'unknown';
export type SkillsScriptWhere = 'box' | 'pc';

export interface SkillsCounts {
  bots: number;
  routines: number;
  skills: number;
  scripts: number;
  unverified: number;
}

export interface SkillsMeta {
  title: string;
  subtitle: string;
  owner: string;
  generatedAt: string;
  updatedAt: string;
  updatedBy: string;
  howToUpdate: string;
  notes: string[];
  counts: SkillsCounts;
}

export interface SkillsLabels {
  routineStatus: Record<SkillsRoutineStatus, string>;
  scriptStatus: Record<SkillsScriptStatus, string>;
  where: Record<SkillsScriptWhere, string>;
  tabs: Record<'description' | 'routines' | 'services' | 'skills' | 'scripts', string>;
  botState: Record<SkillsBotState, string>;
  trigger: Record<string, string>;
}

export interface SkillsRoutine {
  id: string;
  title: string;
  trigger: string;
  cron: string | null;
  schedule: string;
  status: SkillsRoutineStatus;
  pausedSince: string | null;
  lastRun: string | null;
  does: string;
  note: string;
  externalId: string | null;
  verified: boolean;
  verifiedNote: string;
}

export interface SkillsService {
  name: string;
  kind: string;
}

export interface SkillsBotSkill {
  skillId: string;
  library?: boolean;
  note: string;
}

export interface SkillsScript {
  path: string;
  where: SkillsScriptWhere;
  language: string;
  purpose: string;
  launch: string;
  status: SkillsScriptStatus;
  statusNote: string;
  verified: boolean;
}

export interface SkillsBot {
  id: string;
  agentShortId: string;
  profile: {
    name: string;
    title: string;
    description: string;
    category: string;
    state: SkillsBotState;
  };
  summary: string;
  duties: string[];
  routines: SkillsRoutine[];
  services: SkillsService[];
  skills: SkillsBotSkill[];
  scripts: SkillsScript[];
  unverified: string[];
}

export interface SkillsHelperFile {
  path: string;
  exists: boolean;
  note: string;
}

export interface SkillLib {
  id: string;
  folder: string;
  name: string;
  description: string;
  versionNote: string;
  usedBy: string[];
  usageVerified: boolean;
  usageNote: string;
  helperFiles: SkillsHelperFile[];
  chars: number;
  fullText: string;
}

export interface SkillsFile {
  meta: SkillsMeta;
  labels: SkillsLabels;
  bots: SkillsBot[];
  skillsLibrary: SkillLib[];
}

export type BackupDay = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type BackupTrigger = 'schedule' | 'manual';

export interface BackupConfig {
  enabled: boolean;
  days: BackupDay[];
  time: string;
  bots: 'all' | string[];
  keep: number;
  lastScheduledRunAt: string | null;
  lastManualRunAt: string | null;
}

export interface BackupIndexEntry {
  folder: string;
  createdAt: string;
  trigger: BackupTrigger;
  botCount: number;
}

export interface BackupIndex {
  backups: BackupIndexEntry[];
}
