import raw from '../data/bots.json';
import type {
  BotsData,
  BotNodeData,
  Category,
  EdgeData,
  Routine,
  RoutineTrigger,
  Section,
  SectionCounters,
  Tour,
} from '../types';

export let data = raw as BotsData;

const nodeMap = new Map<string, BotNodeData>();
const routineMap = new Map<string, Routine>();
const categoryMap = new Map<string, Category>();

function rebuildMaps() {
  nodeMap.clear();
  routineMap.clear();
  categoryMap.clear();
  for (const n of data.nodes) nodeMap.set(n.id, n);
  for (const r of data.routines) routineMap.set(r.id, r);
  for (const c of data.categories) categoryMap.set(c.id, c);
}
rebuildMaps();

/** Десктоп: подменить данные карты на прочитанные с диска (до первого рендера) */
export function setBotsData(next: BotsData) {
  data = next;
  rebuildMaps();
}

export function getNode(id: string): BotNodeData | undefined {
  return nodeMap.get(id);
}

export function getRoutine(id: string): Routine | undefined {
  return routineMap.get(id);
}

export function getCategory(id: string): Category | undefined {
  return categoryMap.get(id);
}

export function getSection(id: string): Section | undefined {
  return data.sections.find((s) => s.id === id);
}

export function getTour(id: string): Tour | undefined {
  return data.tours.find((t) => t.id === id);
}

export function sectionRoute(sectionId: string): string {
  const map: Record<string, string> = {
    all: '/all',
    trading: '/trading',
    x: '/x',
    code: '/code',
    services: '/services',
    routines: '/routines',
  };
  return map[sectionId] ?? '/all';
}

export function routeToSection(pathname: string): string {
  const p = pathname.replace(/^\//, '') || 'all';
  return data.sections.some((s) => s.id === p) ? p : 'all';
}

export function findSectionsForNode(nodeId: string): Section[] {
  return data.sections.filter(
    (s) => s.kind === 'graph' && s.nodeIds.includes(nodeId),
  );
}

export function botIdsInSection(section: Section): string[] {
  if (section.kind === 'routines') {
    return data.nodes.filter((n) => n.type === 'bot').map((n) => n.id);
  }
  return section.nodeIds.filter((id) => nodeMap.get(id)?.type === 'bot');
}

export function routinesInSection(section: Section): Routine[] {
  if (section.id === 'routines' || section.id === 'all') {
    return [...data.routines];
  }
  const botIds = new Set(botIdsInSection(section));
  return data.routines.filter((r) => botIds.has(r.botId));
}

export function botsInSection(section: Section): BotNodeData[] {
  if (section.kind === 'routines' || section.id === 'all') {
    return data.nodes.filter((n) => n.type === 'bot');
  }
  return section.nodeIds
    .map((id) => nodeMap.get(id))
    .filter((n): n is BotNodeData => !!n && n.type === 'bot');
}

export function triggerHumanLabel(trigger: RoutineTrigger): string {
  switch (trigger) {
    case 'cron':
      return 'по расписанию';
    case 'webhook':
      return 'по событию';
    case 'webhook+cron':
      return 'по событию и по расписанию';
    case 'email':
      return 'по письму';
    default:
      return trigger;
  }
}

export function resolveGraphSectionForNode(
  nodeId: string,
  currentSectionId: string,
): string {
  const current = getSection(currentSectionId);
  if (current?.kind === 'graph' && current.nodeIds.includes(nodeId)) {
    return currentSectionId;
  }
  const all = getSection('all');
  if (all?.nodeIds.includes(nodeId)) return 'all';
  const sections = findSectionsForNode(nodeId);
  return sections[0]?.id ?? 'all';
}

export function computeSectionCounters(section: Section): SectionCounters {
  const bots = botsInSection(section);

  let botsActive = 0;
  let botsIdle = 0;
  let botsDormant = 0;
  for (const b of bots) {
    if (b.state === 'active') botsActive++;
    else if (b.state === 'idle') botsIdle++;
    else botsDormant++;
  }

  const routines = routinesInSection(section);
  let routinesActive = 0;
  let routinesPaused = 0;
  let routinesUnknown = 0;
  for (const r of routines) {
    if (r.status === 'active') routinesActive++;
    else if (r.status === 'paused') routinesPaused++;
    else routinesUnknown++;
  }

  return {
    bots: bots.length,
    botsActive,
    botsIdle,
    botsDormant,
    routinesActive,
    routinesPaused,
    routinesUnknown,
  };
}

export function sectionMenuCount(section: Section): number {
  if (section.kind === 'routines') return data.routines.length;
  return botIdsInSection(section).length;
}

export function edgesForSection(section: Section): EdgeData[] {
  const ids = new Set(section.nodeIds);
  return data.edges.filter((e) => ids.has(e.source) && ids.has(e.target));
}

export function routinesForBot(botId: string): Routine[] {
  return data.routines.filter((r) => r.botId === botId);
}

export function incomingEdges(nodeId: string): EdgeData[] {
  return data.edges.filter((e) => e.target === nodeId);
}

export function outgoingEdges(nodeId: string): EdgeData[] {
  return data.edges.filter((e) => e.source === nodeId);
}