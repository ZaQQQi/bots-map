import { data, getCategory, getNode } from '../data';
import type { Section } from '../../types';
import type { LayoutResult, NodeBox } from './types';
import { esc, mean } from './geom';
import { nodesInSection, sectionWorkingEdges } from './shared';

export const ORBIT_W = 176;
export const ORBIT_H = 54;

type P = { x: number; y: number };

/** Равномерные по длине дуги точки на эллипсе (параметр t идёт по часовой от 12 часов). */
function ellipseByArc(a: number, b: number, n: number, offset = 0.5): number[] {
  const steps = 1440;
  const cum: number[] = [0];
  let prev: P = { x: 0, y: -b };
  for (let i = 1; i <= steps; i++) {
    const t = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    const p = { x: a * Math.cos(t), y: b * Math.sin(t) };
    cum.push(cum[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y));
    prev = p;
  }
  const total = cum[steps];
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const target = ((k + offset) / n) * total;
    let i = cum.findIndex((c) => c >= target);
    if (i < 0) i = steps;
    out.push(-Math.PI / 2 + (i / steps) * Math.PI * 2);
  }
  return out;
}

function circMean(angles: number[]): number {
  const sx = mean(angles.map(Math.cos));
  const sy = mean(angles.map(Math.sin));
  return Math.atan2(sy, sx);
}

const norm = (t: number) => {
  let x = t;
  while (x < -Math.PI / 2) x += Math.PI * 2;
  while (x >= (Math.PI * 3) / 2) x -= Math.PI * 2;
  return x;
};

export function layoutOrbits(section: Section): LayoutResult {
  const nodes = nodesInSection(section);
  const edges = sectionWorkingEdges(section);
  const hub = nodes.find((n) => n.category === 'hub');
  const catOrder = data.categories.map((c) => c.id);
  const bots = nodes
    .filter((n) => n.type === 'bot' && n.category !== 'hub')
    .sort(
      (a, b) =>
        catOrder.indexOf(a.category) - catOrder.indexOf(b.category) ||
        nodes.indexOf(a) - nodes.indexOf(b),
    );
  const svcs = nodes.filter((n) => n.type === 'service');

  // Ровные круги (rx = ry). Радиус считается от размера карточки и их числа,
  // чтобы соседние карточки не накладывались и в центре хватило места для «Начальника».
  const cardGap = 28;
  const minR = (n: number) => {
    const count = Math.max(n, 1);
    if (count <= 1) return 260;
    return (ORBIT_W + cardGap) / (2 * Math.sin(Math.PI / count));
  };
  const hubKeep = Math.hypot(ORBIT_W, ORBIT_H) + 64;
  const r1 = Math.max(minR(bots.length), hubKeep, 280);
  const r2 = Math.max(r1 + ORBIT_W + 32, minR(svcs.length));
  const a1 = r1;
  const b1 = r1;
  const a2 = r2;
  const b2 = r2;
  const pad = ORBIT_W / 2 + 48;
  const cx = r2 + pad;
  const cy = r2 + pad;

  const at = (a: number, b: number, t: number): P => ({
    x: cx + a * Math.cos(t),
    y: cy + b * Math.sin(t),
  });

  // Боты по внутреннему кольцу, категории идут секторами.
  const botT = ellipseByArc(a1, b1, bots.length);
  const centre = new Map<string, P>();
  const angleOf = new Map<string, number>();
  bots.forEach((b, i) => {
    centre.set(b.id, at(a1, b1, botT[i]));
    angleOf.set(b.id, botT[i]);
  });

  // Сервисы: угол — среднее по соседям-ботам, затем через соседние сервисы.
  const neighbours = (id: string) =>
    edges
      .filter((e) => e.source === id || e.target === id)
      .map((e) => (e.source === id ? e.target : e.source));
  const want = new Map<string, number>();
  for (let pass = 0; pass < 4; pass++) {
    for (const s of svcs) {
      if (want.has(s.id)) continue;
      const as: number[] = [];
      for (const o of neighbours(s.id)) {
        if (angleOf.has(o)) as.push(angleOf.get(o)!);
        else if (pass > 0 && want.has(o)) as.push(want.get(o)!);
      }
      if (as.length) want.set(s.id, norm(circMean(as)));
    }
  }
  svcs.forEach((s, i) => {
    if (!want.has(s.id)) want.set(s.id, -Math.PI / 2 + (i / Math.max(svcs.length, 1)) * Math.PI * 2);
  });
  const sorted = [...svcs].sort((x, y) => want.get(x.id)! - want.get(y.id)!);
  const ang = sorted.map((s) => want.get(s.id)!);
  const minGap = Math.min(
    Math.PI,
    2 * Math.asin(Math.min(1, (ORBIT_W + cardGap) / (2 * r2))),
  );
  for (let it = 0; it < 80; it++) {
    for (let i = 0; i < ang.length; i++) {
      const j = (i + 1) % ang.length;
      let diff = ang[j] - ang[i];
      if (j === 0) diff += Math.PI * 2;
      if (diff < minGap && ang.length > 1) {
        const push = (minGap - diff) / 2;
        ang[i] -= push;
        ang[j] += push;
      }
    }
  }
  sorted.forEach((s, i) => {
    centre.set(s.id, at(a2, b2, ang[i]));
    angleOf.set(s.id, ang[i]);
  });
  if (hub) centre.set(hub.id, { x: cx, y: cy });

  const positions: LayoutResult['positions'] = {};
  const boxes: LayoutResult['boxes'] = {};
  const box: NodeBox = { variant: 'compact', w: ORBIT_W, h: ORBIT_H };
  for (const [id, c] of centre) {
    positions[id] = { x: c.x - ORBIT_W / 2, y: c.y - ORBIT_H / 2 };
    boxes[id] = box;
  }

  // Фон: сектора категорий и кольца (один декоративный SVG-слой).
  const bx0 = cx - a2 - ORBIT_W - 40;
  const by0 = cy - b2 - ORBIT_H - 40;
  const bw = (a2 + ORBIT_W + 40) * 2;
  const bh = (b2 + ORBIT_H + 40) * 2;
  let svg = '';
  const polar = (k: number, t: number): P => at(a2 * k, b2 * k, t);
  const catGroups = new Map<string, number[]>();
  bots.forEach((b, i) => {
    if (!catGroups.has(b.category)) catGroups.set(b.category, []);
    catGroups.get(b.category)!.push(botT[i]);
  });
  const keys = [...catGroups.keys()];
  keys.forEach((cat, ki) => {
    const ts = catGroups.get(cat)!;
    const next = catGroups.get(keys[(ki + 1) % keys.length])![0];
    const prevL = catGroups.get(keys[(ki - 1 + keys.length) % keys.length])!;
    const prevLast = prevL[prevL.length - 1];
    const wrapPrev = ki === 0 ? prevLast - Math.PI * 2 : prevLast;
    const wrapNext = ki === keys.length - 1 ? next + Math.PI * 2 : next;
    let t0 = (wrapPrev + ts[0]) / 2;
    let t1 = (ts[ts.length - 1] + wrapNext) / 2;
    if (keys.length === 1) {
      t0 = -Math.PI / 2;
      t1 = (Math.PI * 3) / 2;
    }
    if (t1 < t0) t1 += Math.PI * 2;
    const color = getCategory(cat)?.color ?? '#64748b';
    const pts: string[] = [];
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const p = polar(1.16, t0 + ((t1 - t0) * i) / N);
      pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    for (let i = N; i >= 0; i--) {
      const p = polar(0.34, t0 + ((t1 - t0) * i) / N);
      pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    svg += `<polygon points="${pts.join(' ')}" fill="${color}" fill-opacity="0.07" stroke="${color}" stroke-opacity="0.28" stroke-width="1"/>`;
    const tm = (t0 + t1) / 2;
    const lp = polar((r1 + r2) / (2 * r2), tm);
    svg += `<text x="${lp.x.toFixed(1)}" y="${lp.y.toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="1" fill="${color}" opacity="0.9">${esc((getCategory(cat)?.label ?? cat).toUpperCase())}</text>`;
  });
  svg += `<circle cx="${cx}" cy="${cy}" r="${r1}" fill="none" stroke="#334155" stroke-width="1.2" stroke-dasharray="3 7"/>`;
  svg += `<circle cx="${cx}" cy="${cy}" r="${r2}" fill="none" stroke="#334155" stroke-width="1" stroke-dasharray="2 8"/>`;
  svg += `<circle cx="${cx}" cy="${cy}" r="${Math.max(90, Math.hypot(ORBIT_W, ORBIT_H) / 2 + 18)}" fill="#f59e0b" fill-opacity="0.05" stroke="#f59e0b" stroke-opacity="0.35"/>`;

  // Рёбра: от центра к центру под карточками, дуги прижаты к кольцам.
  const edgeMeta: LayoutResult['edgeMeta'] = {};
  for (const e of edges) {
    const s = centre.get(e.source);
    const t = centre.get(e.target);
    if (!s || !t) continue;
    const mid = { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 };
    const d = Math.hypot(s.x - t.x, s.y - t.y);
    const rx = (mid.x - cx) / a1;
    const ry = (mid.y - cy) / b1;
    const rho = Math.max(Math.hypot(rx, ry), 0.001);
    const ux = (mid.x - cx) / (rho * a1);
    const uy = (mid.y - cy) / (rho * b1);
    const bot = getNode(e.source)?.type === 'bot' && getNode(e.target)?.type === 'bot';
    const bothSvc = getNode(e.source)?.type !== 'bot' && getNode(e.target)?.type !== 'bot';
    const ringR = bothSvc ? 1 + (a2 - a1) / a1 : 1;
    const pushRho = Math.max(rho + (d / 900) * 0.9, bot ? 1.18 : ringR * 1.06);
    const near = d < 260;
    const ctl = near ? mid : { x: cx + ux * pushRho * a1, y: cy + uy * pushRho * b1 };
    const botEnd = getNode(e.source)?.type === 'bot' ? e.source : getNode(e.target)?.type === 'bot' ? e.target : e.source;
    const cat = getNode(botEnd)?.category ?? 'external';
    edgeMeta[e.id] = {
      route: {
        d: near
          ? `M${s.x.toFixed(1)},${s.y.toFixed(1)} L${t.x.toFixed(1)},${t.y.toFixed(1)}`
          : `M${s.x.toFixed(1)},${s.y.toFixed(1)} Q${ctl.x.toFixed(1)},${ctl.y.toFixed(1)} ${t.x.toFixed(1)},${t.y.toFixed(1)}`,
        label: { x: (mid.x + ctl.x) / 2, y: (mid.y + ctl.y) / 2 },
        color: getCategory(cat)?.color,
        width: 1.8,
      },
    };
  }

  return {
    layoutId: 'orbits',
    positions,
    boxes,
    stationLabel: {},
    groups: [
      {
        id: 'layout-group-orbit-bg',
        label: '',
        x: bx0,
        y: by0,
        width: bw,
        height: bh,
        color: '#334155',
        kind: 'svg',
        svg,
      },
    ],
    edgeMeta,
    transferNodes: new Set(),
    layoutHint: 'В центре — Начальника, внутреннее кольцо — боты, внешнее — сервисы',
  };
}
