import { getCategory } from '../data';
import type { Section } from '../../types';
import type { LayoutResult } from './types';
import {
  defaultMetroLines,
  nodesInSection,
  sectionWorkingEdges,
} from './shared';

export function layoutMetro(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const edges = sectionWorkingEdges(section);
  const lines = defaultMetroLines(section, edges);
  const positions: Record<string, { x: number; y: number }> = {};
  const edgeMeta: LayoutResult['edgeMeta'] = {};
  const nodeLineCount = new Map<string, number>();

  const hub = nodes.find((n) => n.category === 'hub');
  if (hub) {
    positions[hub.id] = { x: 40, y: 40 };
  }

  let y = hub ? 160 : 60;
  const lineColors = new Map<string, string>();

  for (const line of lines) {
    const color = getCategory(line.colorCategory)?.color ?? '#64748b';
    lineColors.set(line.id, color);
    const lineNodeIds = new Set<string>();
    if (line.nodeIds?.length) {
      line.nodeIds.forEach((id) => {
        if (section.nodeIds.includes(id)) lineNodeIds.add(id);
      });
    }
    for (const e of edges) {
      const lid =
        e.line ??
        (e.kind === 'infra' ? 'infra' : line.id);
      if (lid === line.id || (!e.line && line.nodeIds?.includes(e.source))) {
        if (section.nodeIds.includes(e.source)) lineNodeIds.add(e.source);
        if (section.nodeIds.includes(e.target)) lineNodeIds.add(e.target);
      }
      if (e.line === line.id) {
        lineNodeIds.add(e.source);
        lineNodeIds.add(e.target);
      }
    }

    const ordered = topologicalLineOrder([...lineNodeIds], edges);
    let x = 60;
    for (const id of ordered) {
      if (id === hub?.id) continue;
      if (!positions[id]) {
        positions[id] = { x, y };
        x += 280;
      }
      nodeLineCount.set(id, (nodeLineCount.get(id) ?? 0) + 1);
    }
    y += 150;
  }

  for (const n of nodes) {
    if (!positions[n.id] && n.category !== 'hub') {
      positions[n.id] = { x: 40, y };
      y += 120;
    }
  }

  for (const e of edges) {
    const lineId = e.line ?? 'default';
    edgeMeta[e.id] = {
      pathStyle: 'smoothstep',
      lineColor: lineColors.get(lineId) ?? undefined,
    };
  }

  const transferNodes = new Set(
    [...nodeLineCount.entries()]
      .filter(([, c]) => c > 1)
      .map(([id]) => id),
  );

  return {
    layoutId: 'metro',
    positions,
    groups: [],
    edgeMeta,
    transferNodes,
  };
}

function topologicalLineOrder(nodeIds: string[], edges: import('../../types').EdgeData[]): string[] {
  const set = new Set(nodeIds);
  const incoming = new Map<string, number>();
  nodeIds.forEach((id) => incoming.set(id, 0));
  for (const e of edges) {
    if (set.has(e.source) && set.has(e.target)) {
      incoming.set(e.target, (incoming.get(e.target) ?? 0) + 1);
    }
  }
  const roots = nodeIds.filter((id) => (incoming.get(id) ?? 0) === 0);
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    order.push(id);
    for (const e of edges) {
      if (e.source === id && set.has(e.target)) visit(e.target);
    }
  };
  for (const r of roots.length ? roots : nodeIds) visit(r);
  for (const id of nodeIds) if (!seen.has(id)) order.push(id);
  return order;
}