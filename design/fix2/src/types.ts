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