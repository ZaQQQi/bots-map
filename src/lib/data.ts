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

export const data = raw as BotsData;

const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
const routineMap = new Map(data.routines.map((r) => [r.id, r]));
const categoryMap = new Map(data.categories.map((c) => [c.id, c]));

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