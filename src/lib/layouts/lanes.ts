import { data, getCategory, getNode } from '../data';
import type { BotNodeData, EdgeData, Section } from '../../types';
import type { LayoutResult, NodeBox } from './types';
import { Alloc, longestSegmentMid, roundedPolyline, type Pt } from './geom';
import { nodesInSection, sectionWorkingEdges } from './shared';

/** Размер карточки в схеме «Дорожки». Раскладка считается от него, а не от CSS. */
export const LANE_W = 196;
export const LANE_H = 58;
const COL_GAP = 140;
const ROW = LANE_H + 14;
const LM = 28;
const HEAD = 36;
const PAD = 12;
const LANE_GAP = 40;
const BANNER_H = 96;

/** Какие категории ботов сливаются в одну дорожку (остальные — по одной дорожке на категорию). */
const MERGE: string[][] = [['mail', 'helper']];

interface Lane {
  id: string;
  cats: string[];
  label: string;
  color: string;
}

function buildLanes(nodes: BotNodeData[]): Lane[] {
  const botCats = new Set(
    nodes.filter((n) => n.type === 'bot' && n.category !== 'hub').map((n) => n.category),
  );
  const lanes: Lane[] = [];
  const used = new Set<string>();
  for (const cat of data.categories) {
    if (!botCats.has(cat.id) || used.has(cat.id)) continue;
    const group = MERGE.find((g) => g.includes(cat.id));
    const cats = group ? group.filter((c) => botCats.has(c)) : [cat.id];
    cats.forEach((c) => used.add(c));
    const labels = cats.map((c, i) => {
      const l = getCategory(c)?.label ?? c;
      return i === 0 ? l : l.toLowerCase();
    });
    lanes.push({ id: cats[0], cats, label: labels.join(' и '), color: cat.color });
  }
  return lanes;
}

/** Порядок «по потоку»: кто никого не ждёт — выше. Циклы разрываются по исходному порядку. */
export function flowOrder(ids: string[], edges: EdgeData[]): string[] {
  const left = new Set(ids);
  const out: string[] = [];
  while (left.size) {
    let pick: string | undefined;
    for (const id of ids) {
      if (!left.has(id)) continue;
      const hasIn = edges.some(
        (e) => e.target === id && e.source !== id && left.has(e.source),
      );
      if (!hasIn) {
        pick = id;
        break;
      }
    }
    if (!pick) pick = ids.find((id) => left.has(id))!;
    left.delete(pick);
    out.push(pick);
  }
  return out;
}

export function layoutLanes(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const edges = sectionWorkingEdges(section);
  const lanes = buildLanes(nodes);
  const hub = nodes.find((n) => n.category === 'hub');

  const laneOfBot = new Map<string, number>();
  nodes.forEach((n) => {
    if (n.type !== 'bot' || n.category === 'hub') return;
    const li = lanes.findIndex((l) => l.cats.includes(n.category));
    if (li >= 0) laneOfBot.set(n.id, li);
  });

  // Сервисы: дорожка с наибольшим числом связей; потом — через соседние сервисы.
  const laneOf = new Map<string, number>(laneOfBot);
  const services = nodes.filter((n) => n.type === 'service');
  const neighbours = (id: string) =>
    edges
      .filter((e) => e.source === id || e.target === id)
      .map((e) => (e.source === id ? e.target : e.source));
  const vote = (id: string, fromBotsOnly: boolean): number | null => {
    const v = new Map<number, number>();
    for (const o of neighbours(id)) {
      if (fromBotsOnly && getNode(o)?.type !== 'bot') continue;
      const li = laneOf.get(o);
      if (li === undefined) continue;
      v.set(li, (v.get(li) ?? 0) + 1);
    }
    let best: number | null = null;
    let bc = 0;
    for (const [li, c] of [...v.entries()].sort((a, b) => a[0] - b[0])) {
      if (c > bc) {
        bc = c;
        best = li;
      }
    }
    return best;
  };
  for (const s of services) {
    const li = vote(s.id, true);
    if (li !== null) laneOf.set(s.id, li);
  }
  for (let pass = 0; pass < 4; pass++) {
    for (const s of services) {
      if (laneOf.has(s.id)) continue;
      const li = vote(s.id, false);
      if (li !== null) laneOf.set(s.id, li);
    }
  }
  // Сервисы вообще без связей с дорожками (раздел «Сервисы»): отдельная дорожка.
  const orphan = services.filter((s) => !laneOf.has(s.id));
  if (orphan.length) {
    lanes.push({
      id: 'other',
      cats: [],
      label: getCategory('external')?.label ?? 'Сервисы',
      color: getCategory('external')?.color ?? '#64748b',
    });
    orphan.forEach((s) => laneOf.set(s.id, lanes.length - 1));
  }

  // Колонки: 0 источник, 1 боты, 2 результат.
  const colOf = new Map<string, number>();
  for (const n of nodes) {
    if (n.category === 'hub') continue;
    if (n.type === 'bot') {
      colOf.set(n.id, 1);
      continue;
    }
    const out = edges.filter((e) => e.source === n.id).length;
    const inn = edges.filter((e) => e.target === n.id).length;
    colOf.set(n.id, out > inn ? 0 : 2);
  }

  const colX = [LM, LM + LANE_W + COL_GAP, LM + 2 * (LANE_W + COL_GAP)];
  const gutter = [colX[0] + LANE_W + COL_GAP / 2, colX[1] + LANE_W + COL_GAP / 2];
  const contentW = colX[2] + LANE_W + 56;

  const positions: LayoutResult['positions'] = {};
  const boxes: LayoutResult['boxes'] = {};
  const groups: LayoutResult['groups'] = [];
  const box: NodeBox = { variant: 'compact', w: LANE_W, h: LANE_H };
  const laneTop: number[] = [];
  const laneBottom: number[] = [];
  const rowOf = new Map<string, number>();

  let y = 0;
  if (hub) {
    groups.push({
      id: 'layout-group-hub',
      label: `${hub.title} — задачи по запросу, постоянных линий к ботам нет`,
      x: 0,
      y,
      width: contentW,
      height: BANNER_H,
      color: getCategory('hub')?.color ?? '#f59e0b',
      kind: 'banner',
    });
    positions[hub.id] = { x: LM, y: y + HEAD - 4 };
    boxes[hub.id] = box;
    y += BANNER_H + 30;
  }
  const headY = y;
  groups.push(
    ...['Источник', 'Боты', 'Результат'].map((t, i) => ({
      id: `layout-group-head-${i}`,
      label: t,
      x: colX[i],
      y: headY,
      width: LANE_W,
      height: 18,
      color: '#94a3b8',
      kind: 'text' as const,
    })),
  );
  y += 26;

  lanes.forEach((lane, li) => {
    const botIds = flowOrder(
      nodes.filter((n) => n.type === 'bot' && laneOf.get(n.id) === li).map((n) => n.id),
      edges,
    );
    botIds.forEach((id, i) => rowOf.set(id, i));
    const cols: string[][] = [[], botIds, []];
    const svc = nodes.filter((n) => n.type === 'service' && laneOf.get(n.id) === li);
    for (const c of [0, 2]) {
      const mine = svc.filter((n) => colOf.get(n.id) === c);
      const items = mine.map((n) => {
        const rows = neighbours(n.id)
          .map((o) => (laneOf.get(o) === li ? rowOf.get(o) : undefined))
          .filter((r): r is number => r !== undefined);
        return {
          id: n.id,
          desired: rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : 1e6,
        };
      });
      items.sort((a, b) => a.desired - b.desired);
      let last = -1;
      for (const it of items) {
        const r = it.desired > 1e5 ? last + 1 : Math.max(Math.round(it.desired), last + 1);
        rowOf.set(it.id, r);
        cols[c].push(it.id);
        last = r;
      }
    }
    const rows =
      Math.max(
        1,
        ...cols.map((c) => (c.length ? Math.max(...c.map((id) => rowOf.get(id)!)) + 1 : 0)),
      );
    const h = HEAD + rows * ROW - (ROW - LANE_H) + PAD;
    laneTop[li] = y;
    laneBottom[li] = y + h;
    groups.push({
      id: `layout-group-${lane.id}`,
      label: lane.label,
      x: 0,
      y,
      width: contentW,
      height: h,
      color: lane.color,
      kind: 'band',
    });
    cols.forEach((ids, c) =>
      ids.forEach((id) => {
        positions[id] = { x: colX[c], y: y + HEAD + rowOf.get(id)! * ROW };
        boxes[id] = box;
      }),
    );
    y += h + LANE_GAP;
  });

  const rect = (id: string) => {
    const p = positions[id];
    return { x: p.x, y: p.y, w: LANE_W, h: LANE_H, cy: p.y + LANE_H / 2 };
  };

  const alloc = new Alloc();
  const edgeMeta: LayoutResult['edgeMeta'] = {};
  const routeEdge = (e: EdgeData): { pts: Pt[]; color: string } | null => {
    if (!positions[e.source] || !positions[e.target]) return null;
    if (colOf.get(e.source) === undefined || colOf.get(e.target) === undefined) return null;
    const s = rect(e.source);
    const t = rect(e.target);
    const cs = colOf.get(e.source)!;
    const ct = colOf.get(e.target)!;
    const ls = laneOf.get(e.source) ?? 0;
    const lt = laneOf.get(e.target) ?? 0;
    const botEnd =
      getNode(e.source)?.type === 'bot' ? e.source : getNode(e.target)?.type === 'bot' ? e.target : e.source;
    const color = lanes[laneOf.get(botEnd) ?? 0]?.color ?? getCategory('external')!.color;
    const dx = ct - cs;
    let pts: Pt[];
    if (dx === 1) {
      const gx = gutter[cs] + alloc.use(`g${cs}`);
      pts = [{ x: s.x + s.w, y: s.cy }, { x: gx, y: s.cy }, { x: gx, y: t.cy }, { x: t.x, y: t.cy }];
    } else if (dx === -1) {
      const gx = gutter[ct] + alloc.use(`g${ct}`);
      pts = [{ x: s.x, y: s.cy }, { x: gx, y: s.cy }, { x: gx, y: t.cy }, { x: t.x + t.w, y: t.cy }];
    } else if (dx === 0) {
      const gx =
        (cs === 2 ? colX[2] + LANE_W + 22 : gutter[cs]) +
        alloc.use(cs === 2 ? 'r2' : `g${cs}`) +
        (cs === 2 ? 0 : -20);
      pts = [{ x: s.x + s.w, y: s.cy }, { x: gx, y: s.cy }, { x: gx, y: t.cy }, { x: t.x + t.w, y: t.cy }];
    } else {
      const up = t.cy < s.cy || lt < ls;
      const refLane = up ? ls : ls;
      const baseY = up
        ? laneTop[refLane] - LANE_GAP / 2 + alloc.use(`cu${refLane}`, 6)
        : laneBottom[refLane] + LANE_GAP / 2 + alloc.use(`cd${refLane}`, 6);
      if (dx > 0) {
        const g0 = gutter[0] + alloc.use('g0');
        const g1 = gutter[1] + alloc.use('g1');
        pts = [
          { x: s.x + s.w, y: s.cy }, { x: g0, y: s.cy }, { x: g0, y: baseY },
          { x: g1, y: baseY }, { x: g1, y: t.cy }, { x: t.x, y: t.cy },
        ];
      } else {
        const g0 = gutter[0] + alloc.use('g0');
        const g1 = gutter[1] + alloc.use('g1');
        pts = [
          { x: s.x, y: s.cy }, { x: g1, y: s.cy }, { x: g1, y: baseY },
          { x: g0, y: baseY }, { x: g0, y: t.cy }, { x: t.x + t.w, y: t.cy },
        ];
      }
    }
    return { pts, color };
  };

  for (const dry of [true, false]) {
    if (!dry) alloc.finishDry();
    for (const e of edges) {
      const r = routeEdge(e);
      if (!r || dry) continue;
      edgeMeta[e.id] = {
        route: {
          d: roundedPolyline(r.pts, 10),
          label: longestSegmentMid(r.pts),
          color: r.color,
          width: 2,
          dotRadius: 3,
        },
      };
    }
  }

  return {
    layoutId: 'lanes',
    positions,
    boxes,
    stationLabel: {},
    groups,
    edgeMeta,
    transferNodes: new Set(),
    layoutHint: 'Слева направо: источник → бот → результат',
  };
}
