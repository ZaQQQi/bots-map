import type { Section } from '../../types';
import type { LayoutResult } from './types';
import { nodesInSection, sectionWorkingEdges } from './shared';

export function layoutOrbits(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const positions: Record<string, { x: number; y: number }> = {};
  const cx = 520;
  const cy = 420;
  const rBot = 240;
  const rSvc = 400;

  const hub = nodes.find((n) => n.category === 'hub');
  if (hub) {
    positions[hub.id] = { x: cx - 120, y: cy - 46 };
  }

  const bots = nodes.filter((n) => n.type === 'bot' && n.category !== 'hub');
  const byCat = new Map<string, typeof bots>();
  for (const b of bots) {
    if (!byCat.has(b.category)) byCat.set(b.category, []);
    byCat.get(b.category)!.push(b);
  }
  const cats = [...byCat.keys()];
  const total = bots.length;
  let idx = 0;
  for (const cat of cats) {
    const list = byCat.get(cat) ?? [];
    for (let i = 0; i < list.length; i++) {
      const angle = (idx / Math.max(total, 1)) * Math.PI * 2 - Math.PI / 2;
      positions[list[i].id] = {
        x: cx + Math.cos(angle) * rBot - 120,
        y: cy + Math.sin(angle) * rBot - 46,
      };
      idx++;
    }
  }

  const services = nodes.filter((n) => n.type === 'service');
  const edges = sectionWorkingEdges(section);
  let si = 0;
  for (const s of services) {
    const linkedCats = new Set<string>();
    for (const e of edges) {
      const other = e.source === s.id ? e.target : e.target === s.id ? e.source : null;
      if (!other) continue;
      const o = nodes.find((n) => n.id === other);
      if (o?.type === 'bot') linkedCats.add(o.category);
    }
    const cat = linkedCats.values().next().value ?? s.category;
    const catIndex = Math.max(
      0,
      cats.indexOf(cat === 'infra' ? 'code' : cat),
    );
    const angle =
      ((catIndex + si * 0.15) / Math.max(cats.length, 1)) * Math.PI * 2 -
      Math.PI / 2;
    positions[s.id] = {
      x: cx + Math.cos(angle) * rSvc - 120,
      y: cy + Math.sin(angle) * rSvc - 46,
    };
    si++;
  }

  return {
    layoutId: 'orbits',
    positions,
    groups: [],
    edgeMeta: {},
    transferNodes: new Set(),
  };
}