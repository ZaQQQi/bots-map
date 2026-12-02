import { getCategory } from '../data';
import type { Section } from '../../types';
import type { LayoutResult } from './types';
import {
  assignLaneId,
  defaultLaneSchemes,
  nodesInSection,
  orderLaneNodes,
  sectionWorkingEdges,
  sharedServiceIds,
} from './shared';

export function layoutLanes(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const edges = sectionWorkingEdges(section);
  const laneSchemes = defaultLaneSchemes();
  const shared = sharedServiceIds(section, edges);
  const positions: Record<string, { x: number; y: number }> = {};
  const groups: LayoutResult['groups'] = [];

  const hub = nodes.find((n) => n.category === 'hub');
  const contentWidth = Math.max(900, section.nodeIds.length * 80);

  if (hub) {
    positions[hub.id] = {
      x: contentWidth / 2 - 120,
      y: 0,
    };
    const hubColor = getCategory('hub')?.color ?? '#f59e0b';
    groups.push({
      id: 'layout-group-hub',
      label: 'Начальника — задачи по запросу',
      x: contentWidth / 2 - 200,
      y: -8,
      width: 400,
      height: 108,
      color: `${hubColor}33`,
    });
  }

  const laneY0 = 130;
  const laneH = 165;
  let laneIndex = 0;

  for (const lane of laneSchemes) {
    const laneNodes = nodes.filter(
      (n) =>
        n.category !== 'hub' &&
        assignLaneId(n, section, edges, laneSchemes, shared) === lane.id,
    );
    if (laneNodes.length === 0) continue;

    const y = laneY0 + laneIndex * laneH;
    const color = getCategory(lane.colorCategory)?.color ?? '#64748b';
    groups.push({
      id: `layout-group-${lane.id}`,
      label: lane.label,
      x: 16,
      y: y - 28,
      width: contentWidth,
      height: laneH - 24,
      color: `${color}22`,
    });

    const ordered = orderLaneNodes(
      laneNodes.map((n) => n.id),
      edges,
    );
    let x = 40;
    for (const id of ordered) {
      positions[id] = { x, y: y + 36 };
      x += 270;
    }
    laneIndex++;
  }

  return {
    layoutId: 'lanes',
    positions,
    groups,
    edgeMeta: {},
    transferNodes: new Set(),
  };
}