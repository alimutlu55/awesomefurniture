import type { ShapePoint, WardrobeShape } from '../../../../design/domain/wardrobe/shape/outline';
import { withRear } from './depth-shape';

const EPS = 1e-9;
type Line = (x: number) => number;

/** A stretch of the top between two steps, straight on past its ends. */
function lineOf(run: readonly ShapePoint[]): Line {
  return x => {
    const k = run.findIndex((p, i) => i > 0 && x <= p.x), b = run.at(k)!, a = run.at(k - 1)!;
    return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
  };
}

/** The lowest a run of the top is within `reach` of each place along it, as a line of its own. */
function lowestWithin(run: readonly ShapePoint[], reach: number): ShapePoint[] {
  const from = run[0]!.x, to = run.at(-1)!.x, line = lineOf(run), bends = run.slice(1, -1);
  const near = (x: number): Line[] => [q => line(q - reach), q => line(q + reach), ...bends.filter(b => Math.abs(b.x - x) < reach).map(b => () => b.y)];
  const lowest = (x: number, of: readonly Line[]) => Math.min(...of.map(f => f(x)));
  const xs = [from, to, ...bends.flatMap(b => [b.x - reach, b.x + reach]).filter(x => x > from + EPS && x < to - EPS)].sort((a, b) => a - b);
  const out: ShapePoint[] = [];
  const add = (x: number, y: number) => {
    const b = out.at(-1), a = out.at(-2);
    if (b && x - b.x < EPS) return;
    // A place on the straight line between its neighbours is no corner of the top.
    if (a && b && Math.abs(a.y + (y - a.y) * (b.x - a.x) / (x - a.x) - b.y) < 1e-7) out.pop();
    out.push({ x, y });
  };
  xs.slice(1).forEach((x1, i) => {
    const x0 = xs[i]!, of = near((x0 + x1) / 2);
    if (x1 - x0 < EPS) return;
    // Between two bends each is straight, so the lowest of them turns only where two cross.
    const crossings = of.flatMap((f, k) => of.slice(k + 1).flatMap(g => {
      const d0 = f(x0) - g(x0), d1 = f(x1) - g(x1);
      return d0 * d1 < 0 ? [x0 + (x1 - x0) * d0 / (d0 - d1)] : [];
    })).sort((a, b) => a - b);
    for (const x of [x0, ...crossings, x1]) add(x, lowest(x, of));
  });
  return out;
}

/**
 * The top a door opens under: a ceiling as steep as the piece's own top lies on it and runs on over the floor in front.
 * As a door opens its corner at the hinges comes over sideways by `reach` cm (hinge-room.ts hingeThrow), to where that
 * ceiling is lower, so at each place the door goes no higher than the lowest the top is within that reach. A level
 * stretch stays as it is, a slope moves down as a whole, and steps stay where they are.
 */
export function openingShape(shape: WardrobeShape, reach: number): WardrobeShape {
  const { top } = shape, sloping = top.some((p, i) => i > 0 && p.x - top[i - 1]!.x > EPS && Math.abs(p.y - top[i - 1]!.y) > EPS);
  if (!sloping || reach <= 0) return shape;
  const runs: ShapePoint[][] = [[]];
  for (const p of top) {
    const last = runs.at(-1)!;
    if (last.length && p.x - last.at(-1)!.x <= EPS) runs.push([p]); else last.push(p);
  }
  const lowered = runs.flatMap(run => run.length > 1 ? lowestWithin(run, reach) : run);
  return { ...shape, ...withRear(shape, lowered) };
}
