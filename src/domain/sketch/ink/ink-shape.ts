/**
 * A pen stroke read for its shape, as a person sees what they drew (docs/sketch.md#drawing-freely): the straight runs in
 * it (across, upright or slanted), the bends between them, sharp or curved, with how curved, whether it closes on itself,
 * and whether it is a scratch-out. Nothing here knows boards: ink-read.ts says what the shape means for the drawing.
 *
 * World centimetres, y up. `scale` is centimetres to a screen pixel at the view's zoom: a hand's wobble is a few pixels
 * whatever the zoom, so every tolerance for it is set in pixels.
 */
export interface InkPoint { readonly x: number; readonly y: number }
export type InkAxis = 'h' | 'v' | 'd';
/** A straight run: `a` to `b` along the stroke. An upright or across run is laid on its line (its points' median). */
export interface InkRun { readonly axis: InkAxis; readonly a: InkPoint; readonly b: InkPoint; readonly length: number }
/** Where two runs meet: `corner` where their lines cross, `radius` how curved the turn is (0: sharp). */
export interface InkBend { readonly after: number; readonly corner: InkPoint; readonly radius: number }
export interface InkBox { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
export interface InkShape {
  readonly points: readonly InkPoint[];
  readonly runs: readonly InkRun[];
  readonly bends: readonly InkBend[];
  readonly closed: boolean;
  readonly length: number;
  readonly box: InkBox;
  /** Drawn back and forth over one place, as a word is scratched out. */
  readonly scratch: boolean;
}

/** How far a run's direction may lean off across or upright and still be one: degrees. */
const AXIS_LEAN = 24;
/** How far a whole run, end to end, may lean off across or upright: degrees. */
const TRUE_LEAN = 13;
const DEG = Math.PI / 180;

const dist = (a: InkPoint, b: InkPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const median = (values: readonly number[]) => { const s = [...values].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };

/** The stroke at an even spacing along it. */
function resample(points: readonly InkPoint[], step: number): InkPoint[] {
  const out: InkPoint[] = [points[0]!];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, d = dist(a, b);
    if (d < 1e-9) continue;
    let along = step - carry;
    while (along <= d) { out.push({ x: a.x + (b.x - a.x) * along / d, y: a.y + (b.y - a.y) * along / d }); along += step; }
    carry = (carry + d) % step;
  }
  const last = points.at(-1)!;
  if (dist(out.at(-1)!, last) > step * .3) out.push(last);
  return out;
}

/** Across, upright, or slanted one way or the other (a V is two slants that lean apart). */
type Lean = 'h' | 'v' | 'd/' | 'd\\';
const classOf = (angle: number): Lean => {
  const a = ((angle % Math.PI) + Math.PI) % Math.PI / DEG;
  return a <= AXIS_LEAN || a >= 180 - AXIS_LEAN ? 'h' : Math.abs(a - 90) <= AXIS_LEAN ? 'v' : a < 90 ? 'd/' : 'd\\';
};
const axisOf = (lean: Lean): InkAxis => lean === 'h' || lean === 'v' ? lean : 'd';

interface Group { axis: Lean; from: number; to: number }

export function inkShape(raw: readonly InkPoint[], scale: number): InkShape {
  const length0 = raw.slice(1).reduce((sum, p, i) => sum + dist(raw[i]!, p), 0);
  const xs = raw.map(p => p.x), ys = raw.map(p => p.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const diag = Math.hypot(box.x1 - box.x0, box.y1 - box.y0);
  const step = Math.max(scale * 2.5, length0 / 160, 1e-3);
  const points = raw.length > 1 ? resample(raw, step) : [...raw];
  const n = points.length;
  if (n < 3) return { points, runs: [], bends: [], closed: false, length: length0, box, scratch: false };
  // The direction at each point, over a few pixels either side: a hand's tremor is not a turn.
  const w = Math.max(1, Math.round(scale * 7 / step));
  const angle = points.map((_, i) => { const a = points[Math.max(0, i - w)]!, b = points[Math.min(n - 1, i + w)]!; return Math.atan2(b.y - a.y, b.x - a.x); });
  // Runs of one direction; a blip shorter than a run can be is folded into what is either side of it.
  const minRun = Math.max(scale * 16, diag * .06);
  let groups: Group[] = [];
  for (let i = 0; i < n; i++) {
    const axis = classOf(angle[i]!), last = groups.at(-1);
    if (last && last.axis === axis) last.to = i; else groups.push({ axis, from: i, to: i });
  }
  const span = (g: Group) => (g.to - g.from) * step;
  for (let pass = 0; pass < 3; pass++) {
    const next: Group[] = [];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i]!, before = next.at(-1), after = groups[i + 1];
      if (span(g) < minRun && before && after && before.axis === after.axis) { before.to = after.to; i++; continue; }
      if (before && before.axis === g.axis) { before.to = g.to; continue; }
      next.push({ ...g });
    }
    groups = next;
  }
  // A run is long enough and straight: a slanted stretch whose direction keeps turning is the middle of a curve.
  const straight = (g: Group) => {
    if (span(g) < minRun) return false;
    if (axisOf(g.axis) !== 'd') return true;
    // Its two halves head the same way (a curve's do not), read inside the run, clear of the turns at its ends.
    const a = Math.min(g.from + w, g.to), b = Math.max(g.to - w, a), m = Math.round((a + b) / 2);
    const head = (i: number, j: number) => Math.atan2(points[j]!.y - points[i]!.y, points[j]!.x - points[i]!.x);
    if (m - a < 2 || b - m < 2) return false;
    const turn = Math.abs(((head(m, b) - head(a, m) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    return turn < 10 * DEG;
  };
  // A run's own direction, end to end: across or upright only within `TRUE_LEAN` of it (a hand's wobble is read over a
  // few pixels, a steep slant over its length).
  const chord = (g: Group) => Math.atan2(points[g.to]!.y - points[g.from]!.y, points[g.to]!.x - points[g.from]!.x);
  const axial = groups.filter(straight).map(g => {
    if (g.axis !== 'h' && g.axis !== 'v') return g;
    const a = ((chord(g) % Math.PI) + Math.PI) % Math.PI / DEG, off = g.axis === 'h' ? Math.min(a, 180 - a) : Math.abs(a - 90);
    return off <= TRUE_LEAN ? g : { ...g, axis: a < 90 ? 'd/' as const : 'd\\' as const };
  });
  // A slant between an across and an upright run is the middle of the turn between them, not a run of its own.
  const kept = axial.filter((g, i) => !(axisOf(g.axis) === 'd' && axial[i - 1] && axial[i + 1]
    && new Set([axisOf(axial[i - 1]!.axis), axisOf(axial[i + 1]!.axis)]).size === 2 && axisOf(axial[i - 1]!.axis) !== 'd' && axisOf(axial[i + 1]!.axis) !== 'd'));
  const runs: InkRun[] = kept.map(g => {
    const pts = points.slice(g.from, g.to + 1), first = pts[0]!, last = pts.at(-1)!;
    if (g.axis === 'h') { const y = median(pts.map(p => p.y)); return { axis: 'h', a: { x: first.x, y }, b: { x: last.x, y }, length: Math.abs(last.x - first.x) }; }
    if (g.axis === 'v') { const x = median(pts.map(p => p.x)); return { axis: 'v', a: { x, y: first.y }, b: { x, y: last.y }, length: Math.abs(last.y - first.y) }; }
    return { axis: axisOf(g.axis), a: first, b: last, length: dist(first, last) };
  });
  const closed = runs.length >= 3 && dist(points[0]!, points.at(-1)!) <= Math.max(scale * 24, diag * .12);
  const bends: InkBend[] = [];
  const pairs = kept.map((_, i) => [i, i + 1] as const).slice(0, closed ? kept.length : kept.length - 1);
  for (const [i, j0] of pairs) {
    const j = j0 % kept.length, g = kept[i]!, h = kept[j]!, r1 = runs[i]!, r2 = runs[j]!;
    const between = j > i ? points.slice(g.to, h.from + 1) : [...points.slice(g.to), ...points.slice(0, h.from + 1)];
    bends.push({ after: i, ...bendOf(r1, r2, between, scale) });
  }
  return { points, runs, bends, closed, length: length0, box, scratch: isScratch(points, angle, length0, diag, scale) };
}

/** Where two runs' lines cross and how curved the turn between them is: the quarter circle, square to both, that the
 * turn's middle passes through (`u + v + √(2uv)` for a point `u` and `v` in from the corner along each run). */
function bendOf(r1: InkRun, r2: InkRun, between: readonly InkPoint[], scale: number): { corner: InkPoint; radius: number } {
  const hv = r1.axis !== 'd' && r2.axis !== 'd' && r1.axis !== r2.axis;
  const corner = hv ? (r1.axis === 'h' ? { x: r2.a.x, y: r1.a.y } : { x: r1.a.x, y: r2.a.y }) : r1.b;
  if (!hv || between.length < 3) return { corner, radius: 0 };
  const hRun = r1.axis === 'h' ? r1 : r2, vRun = r1.axis === 'v' ? r1 : r2;
  // Into each run from the corner.
  const du = Math.sign((hRun.a.x + hRun.b.x) / 2 - corner.x) || 1, dv = Math.sign((vRun.a.y + vRun.b.y) / 2 - corner.y) || 1;
  const radii = between.map(p => ({ u: (p.x - corner.x) * du, v: (p.y - corner.y) * dv }))
    .filter(q => q.u > 0 && q.v > 0 && Math.abs(q.u - q.v) <= .6 * (q.u + q.v))
    .map(q => q.u + q.v + Math.sqrt(2 * q.u * q.v));
  const r = radii.length ? median(radii) : 0;
  // A turn tighter than a few pixels is a sharp corner drawn by hand.
  return { corner, radius: r > scale * 9 ? r : 0 };
}

/** Back and forth: at least three reversals, the line far longer than the place it covers. */
function isScratch(points: readonly InkPoint[], angle: readonly number[], length: number, diag: number, scale: number): boolean {
  if (length < 2.4 * diag || diag < scale * 12) return false;
  let reversals = 0, last = -Infinity;
  const gap = Math.max(3, Math.round(points.length / 40));
  for (let i = gap; i < angle.length - gap; i++) {
    const turn = Math.abs(((angle[i + gap]! - angle[i - gap]! + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    if (turn > 130 * DEG && i - last > 2 * gap) { reversals++; last = i; }
  }
  return reversals >= 3;
}
