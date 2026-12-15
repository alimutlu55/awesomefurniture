/**
 * A pen stroke read for its shape, as a person sees what they drew. A stroke is read
 * whole, as a path that goes across and up and down: every stretch of it is one or the other, whichever it is nearer
 * (there is no "slanted" stretch, so a curve never falls apart: a rounded turn is shared between the two stretches it
 * joins). Each stretch (a run) lies on a line, where the middle of it runs; two runs meet at the corner where their lines
 * cross, and the turn is as curved as the stroke keeps away from that corner: a quarter circle of radius r passes
 * (√2 − 1) r from the corner it rounds, a turn made by hand only a few pixels. So a box, a ∩, a rounded box and a circle
 * are all four runs and their corners, however quickly or roughly drawn. Nothing here knows boards: ink-read.ts says what
 * the shape means for the drawing.
 *
 * World centimetres, y up. `scale` is centimetres to a screen pixel at the view's zoom: a hand's wobble, a fingertip
 * and a screen's samples are pixels whatever the zoom, so the stroke is read in pixels.
 */
export interface InkPoint { readonly x: number; readonly y: number }
export type InkAxis = 'h' | 'v';
export interface InkRun {
  readonly axis: InkAxis;
  /** Its line: y of a run across, x of an upright one. */
  readonly at: number;
  /** Its ends along its axis, low and high: at the corners it turns at, else where it was drawn to. */
  readonly lo: number;
  readonly hi: number;
  /** How much of it is straight: its length less the turns at its ends. */
  readonly straight: number;
  /** How far its middle leans off its axis, degrees. */
  readonly lean: number;
  /** How far its middle bows off a straight line, a share of its length: a hand's line a few hundredths, an arc more. */
  readonly bow: number;
}
/** Where run `after` meets the next one (the first, for the last run of a closed stroke): `corner` where their lines
 * cross, `radius` how curved the turn is (0: sharp), `dx` and `dy` which way the two runs leave the corner (1 or -1). */
export interface InkBend { readonly after: number; readonly corner: InkPoint; readonly radius: number; readonly dx: 1 | -1; readonly dy: 1 | -1 }
export interface InkBox { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
export interface InkShape {
  /** The stroke at an even spacing. */
  readonly points: readonly InkPoint[];
  readonly runs: readonly InkRun[];
  readonly bends: readonly InkBend[];
  /** It ends where it began, having gone round. */
  readonly closed: boolean;
  readonly length: number;
  readonly box: InkBox;
  /** Drawn back and forth over one place, as a word is scratched out. */
  readonly scratch: boolean;
}

/** A turn is a curve when the stroke keeps this far from its corner: pixels, and a share of the shorter line it joins. */
const SHARP_PX = 12, SHARP_SHARE = .06;
/** How far a quarter circle passes from the corner it rounds, a radius. */
const CUT = Math.SQRT2 - 1;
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

interface Group { axis: InkAxis; from: number; to: number }
/** A run in pixels, with where it is in the stroke. */
interface Run { axis: InkAxis; at: number; a: number; b: number; from: number; to: number; lean: number; bow: number
  /** The line it was drawn along, leaning as drawn: through `p`, heading `d` (a unit vector). */
  p: InkPoint; d: InkPoint }

export function inkShape(world: readonly InkPoint[], scale: number): InkShape {
  const raw = world.map(p => ({ x: p.x / scale, y: p.y / scale })).filter((p, i, all) => !i || dist(p, all[i - 1]!) > 1e-6);
  const length = raw.slice(1).reduce((sum, p, i) => sum + dist(raw[i]!, p), 0);
  const xs = raw.map(p => p.x), ys = raw.map(p => p.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const diag = Math.hypot(box.x1 - box.x0, box.y1 - box.y0), cm = (v: number) => v * scale;
  const out = (points: readonly InkPoint[], runs: readonly InkRun[], bends: readonly InkBend[], closed: boolean, scratch: boolean): InkShape =>
    ({ points: points.map(p => ({ x: cm(p.x), y: cm(p.y) })), runs, bends, closed, length: cm(length), box: { x0: cm(box.x0), x1: cm(box.x1), y0: cm(box.y0), y1: cm(box.y1) }, scratch });
  if (raw.length < 2 || length < 8) return out(raw, [], [], false, false);
  const step = Math.min(4, Math.max(2, length / 260)), pts = resample(raw, step), n = pts.length;
  // Which way the stroke heads at each point, over a few pixels either side: a tremor is not a turn.
  const k = Math.max(1, Math.round(8 / step));
  const heading = pts.map((_, i) => { const a = pts[Math.max(0, i - k)]!, b = pts[Math.min(n - 1, i + k)]!; return { x: b.x - a.x, y: b.y - a.y }; });
  const scratch = isScratch(heading, length, diag, step);
  // Stretches across and stretches up and down; one too short to be a line is a blip in the stretch it interrupts, and at
  // an end it is the tick a hand makes putting the pen down or lifting it.
  const least = Math.max(16, Math.min(40, .08 * diag)), endLeast = Math.max(16, Math.min(22, .06 * diag));
  let groups: Group[] = [];
  for (let i = 0; i < n; i++) {
    const axis: InkAxis = Math.abs(heading[i]!.x) >= Math.abs(heading[i]!.y) ? 'h' : 'v', last = groups.at(-1);
    if (last && last.axis === axis) last.to = i; else groups.push({ axis, from: i, to: i });
  }
  const span = (g: Group) => (g.to - g.from) * step;
  for (;;) {
    const inner = groups.slice(1, -1).filter(g => span(g) < least).sort((a, b) => span(a) - span(b))[0];
    if (!inner) break;
    const i = groups.indexOf(inner);
    groups.splice(i - 1, 3, { axis: groups[i - 1]!.axis, from: groups[i - 1]!.from, to: groups[i + 1]!.to });
  }
  while (groups.length > 1 && span(groups[0]!) < endLeast) groups.shift();
  while (groups.length > 1 && span(groups.at(-1)!) < endLeast) groups.pop();
  if (groups.length === 1 && span(groups[0]!) < least) return out(pts, [], [], false, scratch);
  const across = (p: InkPoint, axis: InkAxis) => axis === 'h' ? p.y : p.x, along = (p: InkPoint, axis: InkAxis) => axis === 'h' ? p.x : p.y;
  let runs: Run[] = groups.map(g => {
    // Its line is where its middle half runs: clear of the turns at its ends, and at the crown of an arc.
    const q = Math.floor((g.to - g.from) / 4), mid = pts.slice(g.from + q, g.to - q + 1), body = pts.slice(g.from + Math.floor(q / 2), g.to - Math.floor(q / 2) + 1);
    const first = body[0]!, last = body.at(-1)!;
    const lean = Math.atan2(Math.abs(across(last, g.axis) - across(first, g.axis)), Math.abs(along(last, g.axis) - along(first, g.axis))) / DEG;
    // The line as drawn: heading as its body does, through where its middle runs (an arc's crown, a straight run's middle).
    const far = Math.hypot(last.x - first.x, last.y - first.y) || 1, d = { x: (last.x - first.x) / far, y: (last.y - first.y) / far };
    const crown = pts.slice(g.from + Math.floor(3 * (g.to - g.from) / 8), g.to - Math.floor(3 * (g.to - g.from) / 8) + 1), off = median(crown.map(c => c.y * d.x - c.x * d.y));
    const bow = Math.max(...body.map(c => Math.abs((c.y - first.y) * d.x - (c.x - first.x) * d.y))) / far;
    return { axis: g.axis, at: median(mid.map(p => across(p, g.axis))), a: along(pts[g.from]!, g.axis), b: along(pts[g.to]!, g.axis), from: g.from, to: g.to, lean, bow,
      p: { x: -off * d.y, y: off * d.x }, d };
  });
  // Ended where it began, having gone round: a run begun part of the way along a side and finished from the other end is
  // one run.
  let closed = runs.length >= 3 && dist(pts[0]!, pts[n - 1]!) <= Math.max(28, .22 * diag);
  const lastRun = runs.at(-1)!, firstRun = runs[0]!;
  let wrapped: Run | null = null;
  if (closed && runs.length >= 4 && firstRun.axis === lastRun.axis) {
    const far = firstRun.axis === 'h' ? box.y1 - box.y0 : box.x1 - box.x0;
    if (Math.abs(firstRun.at - lastRun.at) <= Math.max(20, .15 * far)) {
      const w1 = firstRun.to - firstRun.from, w2 = lastRun.to - lastRun.from;
      wrapped = { ...(w1 > w2 ? { ...lastRun, p: firstRun.p, d: firstRun.d } : lastRun), at: (firstRun.at * w1 + lastRun.at * w2) / (w1 + w2), b: firstRun.b };
      runs = [...runs.slice(1, -1), wrapped];
    } else closed = false;
  }
  if (closed && runs.length < 4) closed = false;
  // The turns: where two runs' lines cross, and how far the stroke keeps from there.
  const m = runs.length, turns: { corner: InkPoint; radius: number; dx: 1 | -1; dy: 1 | -1; /** NaN: not drawn (the stroke left it open). */ d: number; sharp: number; most: number }[] = [];
  const middle = (r: Run) => r === wrapped ? Math.floor((r.from + n - 1) / 2) : Math.floor((r.from + r.to) / 2);
  for (let i = 0; i < (closed ? m : m - 1); i++) {
    const r1 = runs[i]!, r2 = runs[(i + 1) % m]!, h = r1.axis === 'h' ? r1 : r2, v = r1.axis === 'h' ? r2 : r1, corner = { x: v.at, y: h.at };
    // Where the two lines cross as drawn (leaning as the hand drew them): the corner the turn is measured from.
    const det = r1.d.x * r2.d.y - r1.d.y * r2.d.x, s = Math.abs(det) > .2 ? ((r2.p.x - r1.p.x) * r2.d.y - (r2.p.y - r1.p.y) * r2.d.x) / det : NaN;
    const met = Number.isFinite(s) ? { x: r1.p.x + s * r1.d.x, y: r1.p.y + s * r1.d.y } : corner;
    // The stroke between the two runs' middles (round the end and the start, where the stroke closes there).
    const from = middle(r1), to = middle(r2);
    const closing = closed && !wrapped && i === m - 1, wraps = r1 === wrapped;
    const between = closing ? [...pts.slice(from), ...pts.slice(0, to + 1)] : wraps ? pts.slice(0, to + 1) : pts.slice(from, to + 1);
    const gap = closing ? dist(pts[0]!, pts[n - 1]!) : 0;
    const d = between.length ? Math.min(...between.map(p => dist(p, met))) : 0;
    // A corner turned by hand passes a few pixels from it, more when drawn quickly (the screen's samples are far apart
    // there and cut it): a curve is one kept well clear, for the size of what is drawn.
    const sparse = Math.max(0, ...raw.slice(1).map((p, j) => Math.min(dist(p, met), dist(raw[j]!, met)) <= 2.5 * d + 12 ? dist(p, raw[j]!) : 0));
    const len1 = Math.abs(r1.b - r1.a), len2 = Math.abs(r2.b - r2.a), sharp = Math.max(SHARP_PX, SHARP_SHARE * Math.min(len1, len2), .42 * sparse);
    const reachH = Math.max(Math.abs(h.a - corner.x), Math.abs(h.b - corner.x)), reachV = Math.max(Math.abs(v.a - corner.y), Math.abs(v.b - corner.y));
    const mid = (r: Run) => (r.a + r.b) / 2;
    turns.push({ corner, radius: 0, dx: mid(h) >= corner.x ? 1 : -1, dy: mid(v) >= corner.y ? 1 : -1, d: gap > sharp ? NaN : d, sharp, most: Math.min(reachH, reachV) });
  }
  // A turn kept clear of its corner is a curve; and where one turn of the stroke is, a turn nearly as clear is one too
  // (an outline's two top corners are drawn alike).
  const clear = turns.some(t => t.d > t.sharp);
  for (const t of turns) if (t.d > t.sharp || clear && t.d > .6 * t.sharp) t.radius = Math.min(t.d / CUT, t.most);
  // Where the stroke began and ended at a corner and left it open, that corner is as the others are when they are all curved.
  const open = turns.find(t => Number.isNaN(t.d)), others = turns.filter(t => t !== open);
  if (open && others.length && others.every(t => t.radius > 0)) open.radius = Math.min(others.reduce((sum, t) => sum + t.radius, 0) / others.length, open.most);
  const before = (i: number) => closed ? turns[(i - 1 + m) % m] : turns[i - 1];
  const made: InkRun[] = runs.map((r, i) => {
    const t0 = before(i), t1 = turns[i];
    const end = (t: typeof t0, free: number) => t ? (r.axis === 'h' ? t.corner.x : t.corner.y) : free;
    const a = end(t0, r.a), b = end(t1, r.b), lo = Math.min(a, b), hi = Math.max(a, b);
    return { axis: r.axis, at: cm(r.at), lo: cm(lo), hi: cm(hi), straight: cm(Math.max(0, hi - lo - (t0?.radius ?? 0) - (t1?.radius ?? 0))), lean: r.lean, bow: r.bow };
  });
  const bends: InkBend[] = turns.map((t, i) => ({ after: i, corner: { x: cm(t.corner.x), y: cm(t.corner.y) }, radius: cm(t.radius), dx: t.dx, dy: t.dy }));
  return out(pts, made, bends, closed, scratch);
}

/** Back and forth: the line turns right back on itself at least three times, and is far longer than the place it covers. */
function isScratch(heading: readonly InkPoint[], length: number, diag: number, step: number): boolean {
  if (length < 2.4 * diag || diag < 12) return false;
  const gap = Math.max(2, Math.round(10 / step)), angle = heading.map(h => Math.atan2(h.y, h.x));
  let reversals = 0, last = -Infinity;
  for (let i = gap; i < angle.length - gap; i++) {
    const turn = Math.abs(((angle[i + gap]! - angle[i - gap]! + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    if (turn > 130 * DEG && i - last > 2 * gap) { reversals++; last = i; }
  }
  return reversals >= 3;
}
