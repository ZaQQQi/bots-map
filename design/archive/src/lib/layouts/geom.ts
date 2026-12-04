export interface Pt {
  x: number;
  y: number;
}

/** Ломаная со скруглёнными углами: M L Q L Q ... L */
export function roundedPolyline(input: Pt[], r = 10): string {
  const pts: Pt[] = [];
  for (const p of input) {
    const last = pts[pts.length - 1];
    if (!last || Math.abs(last.x - p.x) > 0.01 || Math.abs(last.y - p.y) > 0.01) {
      pts.push(p);
    }
  }
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const ax = p1.x - ((p1.x - p0.x) / l1) * rr;
    const ay = p1.y - ((p1.y - p0.y) / l1) * rr;
    const bx = p1.x + ((p2.x - p1.x) / l2) * rr;
    const by = p1.y + ((p2.y - p1.y) / l2) * rr;
    d += ` L${ax.toFixed(1)},${ay.toFixed(1)} Q${p1.x.toFixed(1)},${p1.y.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L${last.x.toFixed(1)},${last.y.toFixed(1)}`;
  return d;
}

/** Середина самого длинного отрезка ломаной (куда ставить подпись ребра). */
export function longestSegmentMid(pts: Pt[]): Pt {
  let best = 0;
  let mid = pts[0] ?? { x: 0, y: 0 };
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (len > best) {
      best = len;
      mid = { x: (pts[i].x + pts[i - 1].x) / 2, y: (pts[i].y + pts[i - 1].y) / 2 };
    }
  }
  return mid;
}

/** Раздаёт смещения, чтобы параллельные линии в одном коридоре не слипались. */
export class Alloc {
  private counts = new Map<string, number>();
  private seen = new Map<string, number>();
  dry = true;

  use(key: string, step = 7): number {
    if (this.dry) {
      this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
      return 0;
    }
    const i = this.seen.get(key) ?? 0;
    this.seen.set(key, i + 1);
    const n = this.counts.get(key) ?? 1;
    return (i - (n - 1) / 2) * step;
  }

  finishDry(): void {
    this.dry = false;
  }
}

export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}
