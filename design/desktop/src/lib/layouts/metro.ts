import { data, getCategory, getNode } from '../data';
import type { EdgeData, Section } from '../../types';
import type { LayoutResult, StationLabelSide } from './types';
import { Alloc, longestSegmentMid, mean, roundedPolyline, type Pt } from './geom';
import { nodesInSection, sectionWorkingEdges } from './shared';

const R = 16; // радиус станции (хватает круглой аватарке)
const LAYER_GAP = 280;
const ROW = 112;
const LM = 90;
const TOP = 250;

/** Категория (цвет) линии метро для ребра: из поля line, иначе по ботам на концах. */
function lineCategory(e: EdgeData, edges: EdgeData[]): string {
  if (e.line) {
    const ml = data.layoutSchemes?.metroLines?.find((l) => l.id === e.line);
    if (ml?.colorCategory) return ml.colorCategory;
  }
  if (e.kind === 'infra') return 'infra';
  const s = getNode(e.source);
  const t = getNode(e.target);
  if (s?.type === 'bot' && s.category !== 'hub') return s.category;
  if (t?.type === 'bot' && t.category !== 'hub') return t.category;
  // сервис — сервис: голоса ботов-соседей обоих концов
  const votes = new Map<string, number>();
  for (const x of edges) {
    for (const end of [e.source, e.target]) {
      if (x.source !== end && x.target !== end) continue;
      const o = getNode(x.source === end ? x.target : x.source);
      if (o?.type === 'bot' && o.category !== 'hub') {
        votes.set(o.category, (votes.get(o.category) ?? 0) + 1);
      }
    }
  }
  const order = data.categories.map((c) => c.id);
  let best = 'external';
  let bc = 0;
  for (const [c, n] of [...votes.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))) {
    if (n > bc) {
      bc = n;
      best = c;
    }
  }
  return best;
}

export function layoutMetro(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const edges = sectionWorkingEdges(section);
  const hub = nodes.find((n) => n.category === 'hub');
  const used = new Set<string>();
  edges.forEach((e) => {
    used.add(e.source);
    used.add(e.target);
  });
  const ids = nodes.filter((n) => used.has(n.id) && n.category !== 'hub').map((n) => n.id);
  const isolated = nodes.filter((n) => !used.has(n.id) && n.category !== 'hub');
  const idx = (id: string) => ids.indexOf(id);
  const outE = new Map<string, EdgeData[]>();
  const inE = new Map<string, EdgeData[]>();
  ids.forEach((id) => {
    outE.set(id, []);
    inE.set(id, []);
  });
  edges.forEach((e) => {
    outE.get(e.source)?.push(e);
    inE.get(e.target)?.push(e);
  });

  // 1) разрываем циклы (обратные рёбра в DFS)
  const state = new Map<string, number>();
  const back = new Set<string>();
  const dfs = (u: string) => {
    state.set(u, 1);
    for (const e of outE.get(u) ?? []) {
      const st = state.get(e.target) ?? 0;
      if (st === 1) back.add(e.id);
      else if (st === 0) dfs(e.target);
    }
    state.set(u, 2);
  };
  ids.forEach((id) => {
    if (!state.has(id)) dfs(id);
  });

  // 2) слои: самый длинный путь по рёбрам без циклов
  const layer = new Map<string, number>();
  const calc = (v: string): number => {
    if (layer.has(v)) return layer.get(v)!;
    layer.set(v, 0);
    let l = 0;
    for (const e of inE.get(v) ?? []) {
      if (back.has(e.id)) continue;
      l = Math.max(l, calc(e.source) + 1);
    }
    layer.set(v, l);
    return l;
  };
  ids.forEach(calc);
  // чистые источники подтягиваем к первому потребителю
  for (const id of ids) {
    const ins = (inE.get(id) ?? []).filter((e) => !back.has(e.id));
    const outs = (outE.get(id) ?? []).filter((e) => !back.has(e.id));
    if (!ins.length && outs.length) {
      layer.set(id, Math.min(...outs.map((e) => layer.get(e.target)!)) - 1);
    }
  }
  const minLayer = Math.min(0, ...ids.map((id) => layer.get(id)!));
  ids.forEach((id) => layer.set(id, layer.get(id)! - minLayer));
  const L = Math.max(0, ...ids.map((id) => layer.get(id)!)) + 1;

  // 3) порядок внутри слоя: категория, затем барицентр
  const catOrder = data.categories.map((c) => c.id);
  const layers: string[][] = Array.from({ length: L }, () => []);
  ids.forEach((id) => layers[layer.get(id)!].push(id));
  layers.forEach((l) =>
    l.sort((a, b) => {
      const na = getNode(a)!;
      const nb = getNode(b)!;
      return catOrder.indexOf(na.category) - catOrder.indexOf(nb.category) || idx(a) - idx(b);
    }),
  );
  const pos = new Map<string, number>();
  const refresh = () =>
    layers.forEach((l) => l.forEach((id, i) => pos.set(id, l.length > 1 ? i / (l.length - 1) : 0.5)));
  refresh();
  const neigh = (id: string) =>
    edges.filter((e) => e.source === id || e.target === id).map((e) => (e.source === id ? e.target : e.source));
  for (let it = 0; it < 10; it++) {
    const dir = it % 2 === 0 ? 1 : -1;
    const range = dir === 1 ? [...Array(L).keys()].slice(1) : [...Array(L).keys()].slice(0, -1).reverse();
    for (const li of range) {
      const ref = li - dir;
      const bary = new Map<string, number>();
      layers[li].forEach((id) => {
        const ps = neigh(id)
          .filter((o) => layer.get(o) === ref)
          .map((o) => pos.get(o)!);
        bary.set(id, ps.length ? mean(ps) : pos.get(id)!);
      });
      layers[li].sort((a, b) => bary.get(a)! - bary.get(b)!);
      refresh();
    }
  }

  // 4) координаты Y: сближаем с соседями, держим минимальный шаг
  const y = new Map<string, number>();
  const maxLen = Math.max(1, ...layers.map((l) => l.length));
  layers.forEach((l) => l.forEach((id, i) => y.set(id, i * ROW + ((maxLen - l.length) * ROW) / 2)));
  for (let it = 0; it < 8; it++) {
    for (const l of it % 2 ? [...layers].reverse() : layers) {
      const want = l.map((id) => {
        const ns = neigh(id).filter((o) => layer.get(o) !== layer.get(id));
        return ns.length ? mean(ns.map((o) => y.get(o)!)) : y.get(id)!;
      });
      const res = want.map((w) => w);
      for (let i = 1; i < res.length; i++) res[i] = Math.max(res[i], res[i - 1] + ROW);
      const shift = mean(want.map((w, i) => w - res[i]));
      for (let i = 0; i < res.length; i++) res[i] += shift;
      for (let i = 1; i < res.length; i++) res[i] = Math.max(res[i], res[i - 1] + ROW);
      l.forEach((id, i) => y.set(id, res[i]));
    }
  }
  const minY = Math.min(...ids.map((id) => y.get(id)!), 0);
  ids.forEach((id) => y.set(id, y.get(id)! - minY + TOP));
  const maxY = Math.max(...ids.map((id) => y.get(id)!), TOP);
  const cxOf = (id: string) => LM + layer.get(id)! * LAYER_GAP;

  // 5) цвета линий и пересадки
  const lineCat = new Map<string, string>();
  edges.forEach((e) => lineCat.set(e.id, lineCategory(e, edges)));
  const transfer = new Set<string>();
  for (const id of ids) {
    const cs = new Set(
      edges.filter((e) => e.source === id || e.target === id).map((e) => lineCat.get(e.id)!),
    );
    if (cs.size > 1) transfer.add(id);
  }

  // 6) маршруты
  const alloc = new Alloc();
  const edgeMeta: LayoutResult['edgeMeta'] = {};
  const route = (e: EdgeData): Pt[] | null => {
    if (!layer.has(e.source) || !layer.has(e.target)) return null;
    const sx = cxOf(e.source);
    const tx = cxOf(e.target);
    const sy = y.get(e.source)!;
    const ty = y.get(e.target)!;
    const dl = layer.get(e.target)! - layer.get(e.source)!;
    if (dl === 1 && !back.has(e.id)) {
      const gx = (sx + tx) / 2 + alloc.use(`g${layer.get(e.source)}`, 9);
      return [{ x: sx, y: sy }, { x: gx, y: sy }, { x: gx, y: ty }, { x: tx, y: ty }];
    }
    if (dl === 0) {
      const gx = sx + 92 + alloc.use(`s${layer.get(e.source)}`, 9);
      return [{ x: sx, y: sy }, { x: gx, y: sy }, { x: gx, y: ty }, { x: tx, y: ty }];
    }
    const up = (sy + ty) / 2 < (TOP + maxY) / 2;
    const key = up ? 'cu' : 'cd';
    const chY = up ? TOP - 52 + alloc.use(key, -9) : maxY + 80 + alloc.use(key, 9);
    const sgn = dl > 0 ? 1 : -1;
    const xo = sx + sgn * LAYER_GAP * 0.4 + alloc.use(`o${layer.get(e.source)}${sgn}`, 9);
    const xi = tx - sgn * LAYER_GAP * 0.4 + alloc.use(`i${layer.get(e.target)}${sgn}`, 9);
    return [
      { x: sx, y: sy }, { x: xo, y: sy }, { x: xo, y: chY },
      { x: xi, y: chY }, { x: xi, y: ty }, { x: tx, y: ty },
    ];
  };
  for (const dry of [true, false]) {
    if (!dry) alloc.finishDry();
    for (const e of edges) {
      const pts = route(e);
      if (!pts || dry) continue;
      const col = getCategory(lineCat.get(e.id)!)?.color ?? '#64748b';
      edgeMeta[e.id] = {
        route: {
          d: roundedPolyline(pts, 16),
          label: longestSegmentMid(pts),
          color: col,
          width: 6,
          dotColor: '#ffffff',
          dotRadius: 2.6,
        },
      };
    }
  }

  const positions: LayoutResult['positions'] = {};
  const boxes: LayoutResult['boxes'] = {};
  const stationLabel: Record<string, StationLabelSide> = {};
  const st = { variant: 'station' as const, w: R * 2, h: R * 2 };
  ids.forEach((id) => {
    positions[id] = { x: cxOf(id) - R, y: y.get(id)! - R };
    boxes[id] = st;
    stationLabel[id] = 'down';
  });

  const groups: LayoutResult['groups'] = [];
  if (hub) {
    positions[hub.id] = { x: 28, y: 28 };
    boxes[hub.id] = { variant: 'compact', w: 196, h: 58 };
    groups.push({
      id: 'layout-group-hub',
      label: 'Диспетчер: задачи по запросу, без постоянных линий',
      x: 236,
      y: 40,
      width: 420,
      height: 20,
      color: getCategory('hub')?.color ?? '#f59e0b',
      kind: 'text',
    });
  }
  if (isolated.length) {
    const iy = maxY + 150;
    groups.push({
      id: 'layout-group-isolated',
      label: 'Без рабочих связей',
      x: LM - R,
      y: iy - 50,
      width: 220,
      height: 20,
      color: '#94a3b8',
      kind: 'text',
    });
    isolated.forEach((n, i) => {
      positions[n.id] = { x: LM + i * 190 - R, y: iy - R };
      boxes[n.id] = st;
      stationLabel[n.id] = 'down';
    });
  }

  return {
    layoutId: 'metro',
    positions,
    boxes,
    stationLabel,
    groups,
    edgeMeta,
    transferNodes: transfer,
    layoutHint: 'Ветка = цепочка работы, кольцо = пересадка',
  };
}
