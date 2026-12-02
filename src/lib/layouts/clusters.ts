import { data, getCategory, getNode } from '../data';
import type { BotNodeData, EdgeData, Section } from '../../types';
import type { LayoutResult, NodeBox } from './types';
import { Alloc, esc, roundedPolyline, type Pt } from './geom';
import { nodesInSection, sectionWorkingEdges } from './shared';

export const CL_W = 196;
export const CL_H = 58;
const IN_GAP = 12;
const PAD = 16;
const HEAD = 40;
const GAP_X = 120;
const GAP_Y = 110;
const BANNER_H = 92;

interface Cluster {
  id: string;
  label: string;
  color: string;
  ids: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  cols: number;
  row: number;
  col: number;
}

const SHARED_MIN_CATS = 3;

export function layoutClusters(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const edges = sectionWorkingEdges(section);
  const hub = nodes.find((n) => n.category === 'hub');
  const catOrder = data.categories.map((c) => c.id);

  const neighbours = (id: string) =>
    edges
      .filter((e) => e.source === id || e.target === id)
      .map((e) => (e.source === id ? e.target : e.source));

  // ближайшие боты через сервисы (до 3 шагов)
  const nearestBots = (id: string): BotNodeData[] => {
    let frontier = [id];
    const seen = new Set([id]);
    for (let d = 0; d < 3; d++) {
      const next: string[] = [];
      const bots: BotNodeData[] = [];
      for (const f of frontier) {
        for (const o of neighbours(f)) {
          if (seen.has(o)) continue;
          seen.add(o);
          const n = getNode(o);
          if (!n) continue;
          if (n.type === 'bot' && n.category !== 'hub') bots.push(n);
          else if (n.category !== 'infra') next.push(o);
          else next.push(o);
        }
      }
      if (bots.length) return bots;
      frontier = next;
    }
    return [];
  };

  const clusterOf = new Map<string, string>();
  for (const n of nodes) {
    if (n.category === 'hub') continue;
    if (n.type === 'bot') clusterOf.set(n.id, n.category);
    else if (n.category === 'infra') clusterOf.set(n.id, 'infra');
  }
  for (const n of nodes) {
    if (n.type !== 'service' || clusterOf.has(n.id)) continue;
    const direct = neighbours(n.id)
      .map((o) => getNode(o))
      .filter((o): o is BotNodeData => !!o && o.type === 'bot' && o.category !== 'hub');
    const pool = direct.length ? direct : nearestBots(n.id);
    const cats = new Map<string, number>();
    pool.forEach((b) => cats.set(b.category, (cats.get(b.category) ?? 0) + 1));
    if (cats.size >= SHARED_MIN_CATS) {
      clusterOf.set(n.id, 'shared');
      continue;
    }
    let best = 'shared';
    let bc = 0;
    for (const [c, k] of [...cats.entries()].sort((a, b) => catOrder.indexOf(a[0]) - catOrder.indexOf(b[0]))) {
      if (k > bc) {
        bc = k;
        best = c;
      }
    }
    clusterOf.set(n.id, best);
  }

  const labelOf = (id: string): { label: string; color: string } => {
    if (id === 'shared') return { label: 'Общие сервисы', color: getCategory('external')?.color ?? '#64748b' };
    const c = getCategory(id);
    return { label: c?.label ?? id, color: c?.color ?? '#64748b' };
  };
  const pref = ['trading', 'infra', 'code', 'social', 'mail', 'helper', 'shared'];
  const clusterIds = [...new Set(clusterOf.values())].sort(
    (a, b) => (pref.indexOf(a) < 0 ? 99 : pref.indexOf(a)) - (pref.indexOf(b) < 0 ? 99 : pref.indexOf(b)),
  );
  const clusters: Cluster[] = clusterIds.map((id) => {
    const members = nodes
      .filter((n) => clusterOf.get(n.id) === id)
      .sort(
        (a, b) =>
          (a.type === 'bot' ? 0 : 1) - (b.type === 'bot' ? 0 : 1) ||
          catOrder.indexOf(a.category) - catOrder.indexOf(b.category) ||
          nodes.indexOf(a) - nodes.indexOf(b),
      )
      .map((n) => n.id);
    const cols = members.length >= 4 ? 2 : 1;
    const rows = Math.ceil(members.length / cols);
    const { label, color } = labelOf(id);
    return {
      id,
      label,
      color,
      ids: members,
      x: 0,
      y: 0,
      w: PAD * 2 + cols * CL_W + (cols - 1) * IN_GAP,
      h: HEAD + rows * CL_H + (rows - 1) * IN_GAP + PAD,
      cols,
      row: 0,
      col: 0,
    };
  });

  // сетка: до 4 кластеров в строке, строк не больше двух
  const perRow = clusters.length <= 4 ? clusters.length : Math.ceil(clusters.length / 2);
  const rowsList: Cluster[][] = [];
  clusters.forEach((c, i) => {
    const r = Math.floor(i / Math.max(perRow, 1));
    (rowsList[r] ??= []).push(c);
    c.row = r;
    c.col = rowsList[r].length - 1;
  });
  let yy = hub ? BANNER_H + 70 : 70;
  const rowTop: number[] = [];
  const rowBottom: number[] = [];
  rowsList.forEach((row, r) => {
    let xx = 0;
    const rh = Math.max(...row.map((c) => c.h));
    row.forEach((c) => {
      c.x = xx;
      c.y = yy;
      xx += c.w + GAP_X;
    });
    rowTop[r] = yy;
    rowBottom[r] = yy + rh;
    yy += rh + GAP_Y;
  });
  const totalW = Math.max(...rowsList.map((row) => row.reduce((a, c) => a + c.w + GAP_X, -GAP_X)));
  // центрируем строки по ширине
  rowsList.forEach((row) => {
    const w = row.reduce((a, c) => a + c.w + GAP_X, -GAP_X);
    const dx = (totalW - w) / 2;
    row.forEach((c) => (c.x += dx));
  });

  const positions: LayoutResult['positions'] = {};
  const boxes: LayoutResult['boxes'] = {};
  const groups: LayoutResult['groups'] = [];
  const box: NodeBox = { variant: 'compact', w: CL_W, h: CL_H };
  const clusterIndex = new Map<string, Cluster>();
  const subtitle = (c: Cluster) => {
    const bots = c.ids.filter((id) => getNode(id)?.type === 'bot').length;
    const svc = c.ids.length - bots;
    return [bots ? `${bots} бот.` : '', svc ? `${svc} серв.` : ''].filter(Boolean).join(' · ');
  };
  for (const c of clusters) {
    clusterIndex.set(c.id, c);
    groups.push({
      id: `layout-group-${c.id}`,
      label: `${c.label}  ·  ${subtitle(c)}`,
      x: c.x,
      y: c.y,
      width: c.w,
      height: c.h,
      color: c.color,
      kind: 'band',
    });
    c.ids.forEach((id, i) => {
      const col = i % c.cols;
      const row = Math.floor(i / c.cols);
      positions[id] = {
        x: c.x + PAD + col * (CL_W + IN_GAP),
        y: c.y + HEAD + row * (CL_H + IN_GAP),
      };
      boxes[id] = box;
    });
  }
  if (hub) {
    groups.push({
      id: 'layout-group-hub',
      label: `${hub.title} — задачи по запросу, без постоянных линий`,
      x: 0,
      y: 0,
      width: totalW,
      height: BANNER_H,
      color: getCategory('hub')?.color ?? '#f59e0b',
      kind: 'banner',
    });
    positions[hub.id] = { x: PAD, y: HEAD - 4 };
    boxes[hub.id] = box;
  }

  const rect = (id: string) => {
    const p = positions[id];
    return { x: p.x, y: p.y, cx: p.x + CL_W / 2, cy: p.y + CL_H / 2 };
  };

  // Внутренние рёбра: ортогонально по щелям между карточками.
  const edgeMeta: LayoutResult['edgeMeta'] = {};
  const inter = new Map<string, { a: Cluster; b: Cluster; edges: EdgeData[] }>();
  for (const e of edges) {
    const ca = clusterIndex.get(clusterOf.get(e.source) ?? '');
    const cb = clusterIndex.get(clusterOf.get(e.target) ?? '');
    if (!ca || !cb || !positions[e.source] || !positions[e.target]) continue;
    if (ca === cb) {
      const s = rect(e.source);
      const t = rect(e.target);
      const botEnd = getNode(e.source)?.type === 'bot' ? e.source : getNode(e.target)?.type === 'bot' ? e.target : e.source;
      const color = getCategory(getNode(botEnd)?.category ?? 'external')?.color;
      let pts: Pt[];
      if (Math.abs(s.x - t.x) < 1) {
        pts = [{ x: s.cx, y: s.cy }, { x: t.cx, y: t.cy }];
      } else if (Math.abs(s.y - t.y) < 1) {
        pts = [{ x: s.cx, y: s.cy }, { x: t.cx, y: t.cy }];
      } else {
        const gx = ca.x + PAD + CL_W + IN_GAP / 2;
        pts = [{ x: s.cx, y: s.cy }, { x: gx, y: s.cy }, { x: gx, y: t.cy }, { x: t.cx, y: t.cy }];
      }
      edgeMeta[e.id] = {
        route: { d: roundedPolyline(pts, 8), color, width: 1.6, dotRadius: 2.6 },
      };
    } else {
      edgeMeta[e.id] = { hidden: true };
      const key = [ca.id, cb.id].sort().join('|');
      if (!inter.has(key)) inter.set(key, { a: ca.id < cb.id ? ca : cb, b: ca.id < cb.id ? cb : ca, edges: [] });
      inter.get(key)!.edges.push(e);
    }
  }

  // Магистрали между кластерами: толщина и цифра = число связей.
  const alloc = new Alloc();
  const trunk = (a: Cluster, b: Cluster): Pt[] => {
    const [p, q] = a.row < b.row || (a.row === b.row && a.col < b.col) ? [a, b] : [b, a];
    const k = `${p.id}|${q.id}`;
    if (p.row === q.row) {
      if (q.col - p.col === 1) {
        const y0 = Math.max(p.y, q.y);
        const y1 = Math.min(p.y + p.h, q.y + q.h);
        const yy2 = (y0 + y1) / 2 + alloc.use(`h${k}`, 14);
        return [{ x: p.x + p.w, y: yy2 }, { x: q.x, y: yy2 }];
      }
      const chY = rowTop[p.row] - 38 + alloc.use(`top${p.row}`, -10);
      const ax = p.x + p.w / 2 + alloc.use(`a${p.id}t`, 16);
      const bx = q.x + q.w / 2 + alloc.use(`a${q.id}t`, 16);
      return [{ x: ax, y: p.y }, { x: ax, y: chY }, { x: bx, y: chY }, { x: bx, y: q.y }];
    }
    const chY = (rowBottom[p.row] + rowTop[q.row]) / 2 + alloc.use(`mid${p.row}`, 12);
    const ax = p.x + p.w / 2 + alloc.use(`a${p.id}b`, 16);
    const bx = q.x + q.w / 2 + alloc.use(`a${q.id}t`, 16);
    return [{ x: ax, y: p.y + p.h }, { x: ax, y: chY }, { x: bx, y: chY }, { x: bx, y: q.y }];
  };

  let trunks = '';
  const bx0 = -40;
  const by0 = -40;
  const bw = totalW + 80;
  const bh = yy - GAP_Y + 80;
  let dotId = 0;
  for (const dry of [true, false]) {
    if (!dry) alloc.finishDry();
    for (const { a, b, edges: es } of inter.values()) {
      const pts = trunk(a, b);
      if (dry) continue;
      const n = es.length;
      const active = es.filter((e) => e.status === 'active').length;
      const idle = es.filter((e) => e.status === 'idle').length;
      const w = Math.min(14, 3 + n * 2.4);
      const d = roundedPolyline(pts, 18);
      const colorCat = (() => {
        const bot = [a, b].find((c) => c.id !== 'shared' && c.id !== 'infra') ?? a;
        return bot.color;
      })();
      const paused = active === 0 && idle === 0;
      const stroke = paused ? '#64748b' : colorCat;
      const op = paused ? 0.75 : idle && !active ? 0.45 : 0.9;
      trunks += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"${paused ? ' stroke-dasharray="9 7"' : ''}/>`;
      if (active) {
        for (let i = 0; i < 2; i++) {
          trunks += `<circle r="3" fill="#ffffff" opacity="0.85"><animateMotion dur="4s" begin="${(i * 2).toFixed(1)}s" repeatCount="indefinite" path="${d}"/></circle>`;
          dotId++;
        }
      }
      // бейдж с числом связей — в середине самого длинного отрезка
      let best = 0;
      let mid = pts[0];
      for (let i = 1; i < pts.length; i++) {
        const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        if (len > best) {
          best = len;
          mid = { x: (pts[i].x + pts[i - 1].x) / 2, y: (pts[i].y + pts[i - 1].y) / 2 };
        }
      }
      trunks += `<circle cx="${mid.x.toFixed(1)}" cy="${mid.y.toFixed(1)}" r="13" fill="#0b1020" stroke="${stroke}" stroke-width="2"/>`;
      trunks += `<text x="${mid.x.toFixed(1)}" y="${(mid.y + 4.5).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="#e6e9f2">${n}</text>`;
      trunks += `<title>${esc(a.label)} ↔ ${esc(b.label)}: ${n}</title>`;
    }
  }
  void dotId;
  groups.push({
    id: 'layout-group-trunks',
    label: '',
    x: bx0,
    y: by0,
    width: bw,
    height: bh,
    color: '#334155',
    kind: 'svg',
    svg: trunks,
    zIndex: -1,
  });

  return {
    layoutId: 'clusters',
    positions,
    boxes,
    stationLabel: {},
    groups,
    edgeMeta,
    transferNodes: new Set(),
    layoutHint: 'Толщина магистрали и цифра = число связей между блоками',
  };
}
