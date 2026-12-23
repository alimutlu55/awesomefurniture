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

/** The stroke in pixels: as it was drawn, how long and how large it is, and the same at an even spacing of `step`. */
interface Drawn { readonly raw: readonly InkPoint[]; readonly length: number; readonly box: InkBox; readonly diag: number }
interface Stroke extends Drawn { readonly pts: readonly InkPoint[]; readonly step: number }
/** A stretch of it going one way, from one point to another. */
interface Group { readonly axis: InkAxis; readonly from: number; to: number }
/** A run in pixels, with where it is in the stroke. */
interface Run { readonly axis: InkAxis; readonly at: number; readonly a: number; readonly b: number; readonly from: number; readonly to: number; readonly lean: number; readonly bow: number
  /** The line it was drawn along, leaning as drawn: through `p`, heading `d` (a unit vector). */
  readonly p: InkPoint; readonly d: InkPoint }
/** The runs of the whole stroke. `wrapped`: the one it began on and came back to, made one (the last of them). */
interface Course { readonly runs: readonly Run[]; readonly closed: boolean; readonly wrapped: Run | null }
/** A turn between two runs, in pixels. */
interface Turn { readonly corner: InkPoint; radius: number; readonly dx: 1 | -1; readonly dy: 1 | -1
  /** How far the stroke keeps from the corner. NaN: not drawn (the stroke left it open). */
  readonly d: number
  /** How far a sharp turn may keep from it, and the largest radius its runs have room for. */
  readonly sharp: number; readonly most: number }
const across = (p: InkPoint, axis: InkAxis) => axis === 'h' ? p.y : p.x, along = (p: InkPoint, axis: InkAxis) => axis === 'h' ? p.x : p.y;

export function inkShape(world: readonly InkPoint[], scale: number): InkShape {
  const drawn = drawnIn(world, scale), cm = (v: number) => v * scale, { raw, length, box } = drawn;
  const out = (points: readonly InkPoint[], runs: readonly InkRun[], bends: readonly InkBend[], closed: boolean, scratch: boolean): InkShape =>
    ({ points: points.map(p => ({ x: cm(p.x), y: cm(p.y) })), runs, bends, closed, length: cm(length), box: { x0: cm(box.x0), x1: cm(box.x1), y0: cm(box.y0), y1: cm(box.y1) }, scratch });
  if (raw.length < 2 || length < 8) return out(raw, [], [], false, false);
  const step = Math.min(4, Math.max(2, length / 260)), pts = resample(raw, step), stroke: Stroke = { ...drawn, pts, step };
  const heading = headings(pts, step), scratch = isScratch(heading, length, drawn.diag, step), groups = stretches(heading, stroke);
  if (!groups) return out(pts, [], [], false, scratch);
  const course = goneRound(groups.map(g => runOf(pts, g)), stroke), { runs, closed } = course, m = runs.length;
  const turns = Array.from({ length: closed ? m : m - 1 }, (_, i) => turnAfter(i, course, stroke));
  curveTurns(turns);
  const before = (i: number) => closed ? turns[(i - 1 + m) % m] : turns[i - 1];
  const bends: InkBend[] = turns.map((t, i) => ({ after: i, corner: { x: cm(t.corner.x), y: cm(t.corner.y) }, radius: cm(t.radius), dx: t.dx, dy: t.dy }));
  return out(pts, runs.map((r, i) => runBetween(r, before(i), turns[i], cm)), bends, closed, scratch);
}

/** The stroke in pixels, a point only where the pen moved. */
function drawnIn(world: readonly InkPoint[], scale: number): Drawn {
  const raw = world.map(p => ({ x: p.x / scale, y: p.y / scale })).filter((p, i, all) => !i || dist(p, all[i - 1]!) > 1e-6);
  const length = raw.slice(1).reduce((sum, p, i) => sum + dist(raw[i]!, p), 0);
  const xs = raw.map(p => p.x), ys = raw.map(p => p.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  return { raw, length, box, diag: Math.hypot(box.x1 - box.x0, box.y1 - box.y0) };
}

/** Which way the stroke heads at each point, over a few pixels either side: a tremor is not a turn. */
function headings(pts: readonly InkPoint[], step: number): InkPoint[] {
  const n = pts.length, k = Math.max(1, Math.round(8 / step));
  return pts.map((_, i) => { const a = pts[Math.max(0, i - k)]!, b = pts[Math.min(n - 1, i + k)]!; return { x: b.x - a.x, y: b.y - a.y }; });
}

/** Stretches across and stretches up and down; one too short to be a line is a blip in the stretch it interrupts, and at
 * an end it is the tick a hand makes putting the pen down or lifting it. Null when all of it is too short for a line. */
function stretches(heading: readonly InkPoint[], { diag, step }: Stroke): Group[] | null {
  const least = Math.max(16, Math.min(40, .08 * diag)), endLeast = Math.max(16, Math.min(22, .06 * diag));
  const groups: Group[] = [], span = (g: Group) => (g.to - g.from) * step;
  heading.forEach((h, i) => {
    const axis: InkAxis = Math.abs(h.x) >= Math.abs(h.y) ? 'h' : 'v', last = groups.at(-1);
    if (last && last.axis === axis) last.to = i; else groups.push({ axis, from: i, to: i });
  });
  for (;;) {
    const inner = groups.slice(1, -1).filter(g => span(g) < least).sort((a, b) => span(a) - span(b))[0];
    if (!inner) break;
    const i = groups.indexOf(inner);
    groups.splice(i - 1, 3, { axis: groups[i - 1]!.axis, from: groups[i - 1]!.from, to: groups[i + 1]!.to });
  }
  while (groups.length > 1 && span(groups[0]!) < endLeast) groups.shift();
  while (groups.length > 1 && span(groups.at(-1)!) < endLeast) groups.pop();
  return groups.length === 1 && span(groups[0]!) < least ? null : groups;
}

/** The line a stretch lies on, and how it was drawn along it. */
function runOf(pts: readonly InkPoint[], g: Group): Run {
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
}

/** Whether the stroke ended where it began, having gone round: a run begun part of the way along a side and finished from
 * the other end is one run then. */
function goneRound(runs: readonly Run[], { pts, box, diag }: Stroke): Course {
  const back = runs.length >= 3 && dist(pts[0]!, pts.at(-1)!) <= Math.max(28, .22 * diag);
  const first = runs[0]!, last = runs.at(-1)!;
  if (!back || runs.length < 4) return { runs, closed: false, wrapped: null };
  if (first.axis !== last.axis) return { runs, closed: true, wrapped: null };
  const far = first.axis === 'h' ? box.y1 - box.y0 : box.x1 - box.x0;
  if (Math.abs(first.at - last.at) <= Math.max(20, .15 * far)) {
    const w1 = first.to - first.from, w2 = last.to - last.from;
    const wrapped = { ...(w1 > w2 ? { ...last, p: first.p, d: first.d } : last), at: (first.at * w1 + last.at * w2) / (w1 + w2), b: first.b };
    const round = [...runs.slice(1, -1), wrapped];
    return { runs: round, closed: round.length >= 4, wrapped };
  }
  return { runs, closed: false, wrapped: null };
}

/** The turn from run `i` to the next (from the last to the first, where the stroke closes): where the two runs' lines
 * cross, and how far the stroke keeps from there. */
function turnAfter(i: number, course: Course, stroke: Stroke): Turn {
  const { runs } = course, r1 = runs[i]!, r2 = runs[(i + 1) % runs.length]!, h = r1.axis === 'h' ? r1 : r2, v = r1.axis === 'h' ? r2 : r1, corner = { x: v.at, y: h.at };
  const met = metAsDrawn(r1, r2) ?? corner, { between, gap } = inkBetween(i, course, stroke);
  const d = between.length ? Math.min(...between.map(p => dist(p, met))) : 0;
  // A corner turned by hand passes a few pixels from it, more when drawn quickly (the screen's samples are far apart
  // there and cut it): a curve is one kept well clear, for the size of what is drawn.
  const { raw } = stroke, sparse = Math.max(0, ...raw.slice(1).map((p, j) => Math.min(dist(p, met), dist(raw[j]!, met)) <= 2.5 * d + 12 ? dist(p, raw[j]!) : 0));
  const len1 = Math.abs(r1.b - r1.a), len2 = Math.abs(r2.b - r2.a), sharp = Math.max(SHARP_PX, SHARP_SHARE * Math.min(len1, len2), .42 * sparse);
  const reachH = Math.max(Math.abs(h.a - corner.x), Math.abs(h.b - corner.x)), reachV = Math.max(Math.abs(v.a - corner.y), Math.abs(v.b - corner.y));
  const mid = (r: Run) => (r.a + r.b) / 2;
  return { corner, radius: 0, dx: mid(h) >= corner.x ? 1 : -1, dy: mid(v) >= corner.y ? 1 : -1, d: gap > sharp ? NaN : d, sharp, most: Math.min(reachH, reachV) };
}

/** Where the lines of two runs cross as drawn (leaning as the hand drew them): the corner their turn is measured from.
 * Null where they hardly cross. */
function metAsDrawn(r1: Run, r2: Run): InkPoint | null {
  const det = r1.d.x * r2.d.y - r1.d.y * r2.d.x, s = Math.abs(det) > .2 ? ((r2.p.x - r1.p.x) * r2.d.y - (r2.p.y - r1.p.y) * r2.d.x) / det : NaN;
  return Number.isFinite(s) ? { x: r1.p.x + s * r1.d.x, y: r1.p.y + s * r1.d.y } : null;
}

/** The stroke between the middles of run `i` and the next (round the end and the start, where the stroke closes there),
 * and how far apart its end and its start are there. */
function inkBetween(i: number, { runs, closed, wrapped }: Course, { pts }: Stroke): { readonly between: readonly InkPoint[]; readonly gap: number } {
  const r1 = runs[i]!, r2 = runs[(i + 1) % runs.length]!, n = pts.length;
  const middle = (r: Run) => r === wrapped ? Math.floor((r.from + n - 1) / 2) : Math.floor((r.from + r.to) / 2);
  const from = middle(r1), to = middle(r2);
  if (closed && !wrapped && i === runs.length - 1) return { between: [...pts.slice(from), ...pts.slice(0, to + 1)], gap: dist(pts[0]!, pts[n - 1]!) };
  return { between: r1 === wrapped ? pts.slice(0, to + 1) : pts.slice(from, to + 1), gap: 0 };
}

/** Which turns are curves, and how curved: put on each. */
function curveTurns(turns: readonly Turn[]) {
  // A turn kept clear of its corner is a curve; and where one turn of the stroke is, a turn nearly as clear is one too
  // (an outline's two top corners are drawn alike).
  const clear = turns.some(t => t.d > t.sharp);
  for (const t of turns) if (t.d > t.sharp || clear && t.d > .6 * t.sharp) t.radius = Math.min(t.d / CUT, t.most);
  // Where the stroke began and ended at a corner and left it open, that corner is as the others are when they are all curved.
  const open = turns.find(t => Number.isNaN(t.d)), others = turns.filter(t => t !== open);
  if (open && others.length && others.every(t => t.radius > 0)) open.radius = Math.min(others.reduce((sum, t) => sum + t.radius, 0) / others.length, open.most);
}

/** A run in centimetres, from the corner it turns at to the next: at an end without a turn, to where it was drawn. */
function runBetween(r: Run, t0: Turn | undefined, t1: Turn | undefined, cm: (px: number) => number): InkRun {
  const end = (t: Turn | undefined, free: number) => t ? along(t.corner, r.axis) : free;
  const a = end(t0, r.a), b = end(t1, r.b), lo = Math.min(a, b), hi = Math.max(a, b);
  return { axis: r.axis, at: cm(r.at), lo: cm(lo), hi: cm(hi), straight: cm(Math.max(0, hi - lo - (t0?.radius ?? 0) - (t1?.radius ?? 0))), lean: r.lean, bow: r.bow };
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
