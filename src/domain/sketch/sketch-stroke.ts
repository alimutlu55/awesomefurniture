/**
 * What a stroke drawn by hand means. A person's line is never straight, a tap moves a little, a box does not close: the
 * sketch reads the stroke's intent, never rejects it. Points in the sketch's centimetres; `slop` is how far a finger
 * or a mouse may wander (a few pixels at the sheet's scale), also in centimetres.
 */
export type Point = { readonly x: number; readonly y: number };

export type StrokeIntent =
  | { readonly kind: 'tap'; readonly x: number; readonly y: number }
  /** A line, straightened: upright (`v`) or flat (`h`), its centre line `at`, the point midway along it. */
  | { readonly kind: 'line'; readonly axis: 'v' | 'h'; readonly at: number; readonly x: number; readonly y: number; readonly length: number }
  /** A closed shape: the rectangle it bounds. */
  | { readonly kind: 'box'; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
  /** Back and forth over something, to rub it out: the area rubbed. */
  | { readonly kind: 'scribble'; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };

/** A line may lean this far from upright or flat (its narrow side over its long side) and still be read as one. */
const LEAN = 0.3;

export function readStroke(points: readonly Point[], slop: number): StrokeIntent | null {
  if (!points.length) return null;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), dx = x1 - x0, dy = y1 - y0;
  let length = 0;
  for (let k = 1; k < points.length; k++) length += Math.hypot(points[k]!.x - points[k - 1]!.x, points[k]!.y - points[k - 1]!.y);
  const first = points[0]!, last = points.at(-1)!;
  if (Math.max(dx, dy) <= slop * 2) return { kind: 'tap', x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const diagonal = Math.hypot(dx, dy), turns = reversals(points, slop);
  if (turns >= 3 && length > 2.5 * diagonal) return { kind: 'scribble', x0, x1, y0, y1 };
  const closes = Math.hypot(last.x - first.x, last.y - first.y) < Math.max(slop * 3, 0.25 * diagonal);
  if (closes && Math.min(dx, dy) > LEAN * Math.max(dx, dy) && length > 1.8 * diagonal) return { kind: 'box', x0, x1, y0, y1 };
  if (Math.min(dx, dy) <= LEAN * Math.max(dx, dy) || Math.min(dx, dy) <= slop * 2) {
    const axis = dy > dx ? 'v' : 'h', across = axis === 'v' ? xs : ys;
    return { kind: 'line', axis, at: median(across), x: (x0 + x1) / 2, y: (y0 + y1) / 2, length: Math.max(dx, dy) };
  }
  return closes ? { kind: 'box', x0, x1, y0, y1 } : null;
}

const median = (v: readonly number[]) => {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** How often the stroke turns back on itself along its main direction (a scribble turns many times). */
function reversals(points: readonly Point[], slop: number): number {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const along = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? xs : ys;
  let turns = 0, dir = 0, anchor = along[0]!;
  for (const v of along) {
    const d = v - anchor;
    if (Math.abs(d) < slop) continue;
    const now = Math.sign(d);
    if (dir && now !== dir) turns++;
    dir = now;
    anchor = v;
  }
  return turns;
}
