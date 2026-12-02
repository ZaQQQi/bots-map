import { data, edgesForSection, getCategory, getNode } from '../data';
import type {
  BotNodeData,
  EdgeData,
  LayoutClusterScheme,
  LayoutLaneScheme,
  MetroLineScheme,
  Section,
} from '../../types';

export function nodesInSection(section: Section): BotNodeData[] {
  return section.nodeIds
    .map((id) => getNode(id))
    .filter((n): n is BotNodeData => !!n);
}

export function sectionWorkingEdges(section: Section): EdgeData[] {
  return edgesForSection(section).filter((e) => e.kind !== 'hub');
}

export function botCategoryLane(category: string): string {
  if (category === 'trading') return 'trading';
  if (category === 'social') return 'social';
  if (category === 'code') return 'code';
  if (category === 'mail' || category === 'helper') return 'mail_helper';
  return 'shared';
}

export function defaultLaneSchemes(): LayoutLaneScheme[] {
  const fromJson = data.layoutSchemes?.lanes;
  if (fromJson?.length) return fromJson;
  return [
    { id: 'trading', label: 'Трейдинг', colorCategory: 'trading' },
    { id: 'social', label: 'X и публикации', colorCategory: 'social' },
    { id: 'code', label: 'Код', colorCategory: 'code' },
    {
      id: 'mail_helper',
      label: 'Почта и помощники',
      colorCategory: 'mail',
    },
    { id: 'shared', label: 'Общие сервисы', colorCategory: 'external' },
  ];
}

export function defaultMetroLines(
  section: Section,
  edges: EdgeData[],
): MetroLineScheme[] {
  const fromJson = data.layoutSchemes?.metroLines;
  if (fromJson?.length) {
    const ids = new Set(section.nodeIds);
    return fromJson.filter(
      (l) =>
        !l.nodeIds?.length ||
        l.nodeIds.some((id) => ids.has(id)) ||
        l.edgeIds?.some((eid) => edges.some((e) => e.id === eid)),
    );
  }
  const lineMap = new Map<string, Set<string>>();
  const lineMeta = new Map<string, { label: string; colorCategory: string }>();

  const ensure = (id: string, label: string, colorCategory: string) => {
    if (!lineMap.has(id)) lineMap.set(id, new Set());
    lineMeta.set(id, { label, colorCategory });
  };

  for (const e of edges) {
    const lineId =
      e.line ??
      (e.kind === 'infra'
        ? 'infra'
        : botCategoryLane(
            getNode(e.source)?.type === 'bot'
              ? getNode(e.source)!.category
              : getNode(e.target)?.category ?? 'external',
          ));
    const cat =
      getNode(e.source)?.category ??
      getNode(e.target)?.category ??
      'external';
    const label =
      data.layoutSchemes?.metroLines?.find((l) => l.id === lineId)?.label ??
      (lineId === 'infra'
        ? 'Компьютеры'
        : getCategory(cat)?.label ?? lineId);
    ensure(lineId, label, cat);
    lineMap.get(lineId)!.add(e.source);
    lineMap.get(lineId)!.add(e.target);
  }

  return [...lineMap.keys()].map((id) => ({
    id,
    label: lineMeta.get(id)!.label,
    colorCategory: lineMeta.get(id)!.colorCategory,
    nodeIds: [...(lineMap.get(id) ?? [])],
  }));
}

export function defaultClusterSchemes(
  section: Section,
  nodes: BotNodeData[],
): LayoutClusterScheme[] {
  const fromJson = data.layoutSchemes?.clusters;
  if (fromJson?.length) {
    return fromJson.filter(
      (c) =>
        !c.nodeIds?.length ||
        c.nodeIds.some((id) => section.nodeIds.includes(id)),
    );
  }
  const cats = new Set(nodes.filter((n) => n.type === 'bot').map((n) => n.category));
  const schemes: LayoutClusterScheme[] = [];
  for (const cat of cats) {
    if (cat === 'hub') continue;
    schemes.push({
      id: cat,
      label: getCategory(cat)?.label ?? cat,
      colorCategory: cat,
    });
  }
  if (nodes.some((n) => n.category === 'infra')) {
    schemes.push({
      id: 'infra',
      label: 'Компьютеры',
      colorCategory: 'infra',
    });
  }
  schemes.push({
    id: 'shared_services',
    label: 'Общие сервисы',
    colorCategory: 'external',
  });
  return schemes;
}

export function sharedServiceIds(
  section: Section,
  edges: EdgeData[],
): Set<string> {
  const shared = new Set<string>();
  for (const id of section.nodeIds) {
    const n = getNode(id);
    if (!n || n.type !== 'service') continue;
    const botCats = new Set<string>();
    for (const e of edges) {
      const other = e.source === id ? e.target : e.target === id ? e.source : null;
      if (!other) continue;
      const o = getNode(other);
      if (o?.type === 'bot') botCats.add(o.category);
    }
    if (botCats.size >= 2) shared.add(id);
  }
  return shared;
}

export function assignLaneId(
  node: BotNodeData,
  _section: Section,
  edges: EdgeData[],
  laneSchemes: LayoutLaneScheme[],
  shared: Set<string>,
): string | null {
  if (node.category === 'hub') return null;
  if (node.lane && laneSchemes.some((l) => l.id === node.lane)) return node.lane;
  for (const lane of laneSchemes) {
    if (lane.nodeIds?.includes(node.id)) return lane.id;
  }
  if (node.type === 'bot') return botCategoryLane(node.category);
  if (shared.has(node.id)) return 'shared';
  if (node.category === 'infra') return 'shared';
  let best = 'shared';
  let bestScore = -1;
  for (const lane of laneSchemes) {
    if (lane.id === 'shared') continue;
    const targetCats = new Set(
      lane.id === 'mail_helper'
        ? ['mail', 'helper']
        : [lane.colorCategory],
    );
    let score = 0;
    for (const e of edges) {
      if (e.source !== node.id && e.target !== node.id) continue;
      const other = e.source === node.id ? e.target : e.source;
      const o = getNode(other);
      if (o?.type === 'bot' && targetCats.has(o.category)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = lane.id;
    }
  }
  return best;
}

export function orderLaneNodes(
  nodeIds: string[],
  edges: EdgeData[],
): string[] {
  const set = new Set(nodeIds);
  const bots = nodeIds.filter((id) => getNode(id)?.type === 'bot');
  const services = nodeIds.filter((id) => getNode(id)?.type === 'service');

  const score = (id: string, dir: 'in' | 'out') => {
    let s = 0;
    for (const e of edges) {
      if (dir === 'out' && e.source === id && set.has(e.target)) s++;
      if (dir === 'in' && e.target === id && set.has(e.source)) s++;
    }
    return s;
  };

  const sources = services
    .filter((id) => score(id, 'out') >= score(id, 'in'))
    .sort((a, b) => score(b, 'out') - score(a, 'out'));
  const sinks = services
    .filter((id) => !sources.includes(id))
    .sort((a, b) => score(b, 'in') - score(a, 'in'));

  return [...sources, ...bots, ...sinks];
}