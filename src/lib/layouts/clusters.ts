import { getCategory } from '../data';
import type { BotNodeData, Section } from '../../types';
import type { LayoutResult } from './types';
import {
  botCategoryLane,
  defaultClusterSchemes,
  nodesInSection,
  sectionWorkingEdges,
  sharedServiceIds,
} from './shared';

function clusterForNode(
  node: BotNodeData,
  schemes: ReturnType<typeof defaultClusterSchemes>,
  shared: Set<string>,
): string {
  for (const c of schemes) {
    if (c.nodeIds?.includes(node.id)) return c.id;
  }
  if (node.category === 'hub') return 'hub';
  if (node.type === 'bot') return botCategoryLane(node.category);
  if (shared.has(node.id) || node.id === 'telegram') return 'shared_services';
  if (node.category === 'infra') return 'infra';
  const cat = node.category;
  if (schemes.some((s) => s.id === cat)) return cat;
  return 'shared_services';
}

export function layoutClusters(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const edges = sectionWorkingEdges(section);
  const schemes = defaultClusterSchemes(section, nodes);
  const shared = sharedServiceIds(section, edges);
  const positions: Record<string, { x: number; y: number }> = {};
  const groups: LayoutResult['groups'] = [];
  const edgeMeta: LayoutResult['edgeMeta'] = {};

  const byCluster = new Map<string, string[]>();
  for (const n of nodes) {
    const cid = clusterForNode(n, schemes, shared);
    if (!byCluster.has(cid)) byCluster.set(cid, []);
    byCluster.get(cid)!.push(n.id);
  }

  const hub = nodes.find((n) => n.category === 'hub');
  if (hub) {
    positions[hub.id] = { x: 400, y: 0 };
    groups.push({
      id: 'layout-group-hub',
      label: 'Начальника',
      x: 300,
      y: -10,
      width: 360,
      height: 100,
      color: '#f59e0b33',
    });
  }

  const clusterIds = [...byCluster.keys()].filter((c) => c !== 'hub');
  const cols = 3;
  const cellW = 340;
  const cellH = 220;
  let gridIndex = 0;

  for (const cid of clusterIds) {
    const scheme = schemes.find((s) => s.id === cid);
    const label = scheme?.label ?? cid;
    const color = getCategory(scheme?.colorCategory ?? 'external')?.color ?? '#64748b';
    const col = gridIndex % cols;
    const row = Math.floor(gridIndex / cols);
    const gx = 40 + col * cellW;
    const gy = 120 + row * cellH;
    groups.push({
      id: `layout-group-${cid}`,
      label,
      x: gx,
      y: gy,
      width: cellW - 24,
      height: cellH - 36,
      color: `${color}22`,
    });
    const ids = byCluster.get(cid) ?? [];
    let ix = 0;
    for (const id of ids) {
      positions[id] = {
        x: gx + 16 + (ix % 2) * 150,
        y: gy + 32 + Math.floor(ix / 2) * 100,
      };
      ix++;
    }
    gridIndex++;
  }

  const clusterOf = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    if (!n) return 'unknown';
    return clusterForNode(n, schemes, shared);
  };

  const pairCount = new Map<string, number>();
  for (const e of edges) {
    const a = clusterOf(e.source);
    const b = clusterOf(e.target);
    if (a === b) continue;
    const key = [a, b].sort().join('|');
    pairCount.set(key, (pairCount.get(key) ?? 0) + 1);
  }

  for (const e of edges) {
    const a = clusterOf(e.source);
    const b = clusterOf(e.target);
    const internal = a === b;
    const key = [a, b].sort().join('|');
    const n = pairCount.get(key) ?? 1;
    edgeMeta[e.id] = {
      pathStyle: internal ? 'bezier' : 'smoothstep',
      strokeWidth: internal ? 1.2 : Math.min(7, 1.2 + n * 0.55),
    };
  }

  return {
    layoutId: 'clusters',
    positions,
    groups,
    edgeMeta,
    transferNodes: new Set(),
  };
}