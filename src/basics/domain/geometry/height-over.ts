import type { P } from '../drawings/drawing';

/** A solid's underside or top over any point of the plan: the plane its corners' heights lie in (`flat` where it is level). */
export function heightOver(points: readonly P[], heights: readonly number[] | undefined, flat: number): (p: P) => number {
  if (!heights) return () => flat;
  // Three corners tell it; the three that span most of the outline, so a sliver of a corner does not.
  const o = points[0]!;
  let most = 0, i = 1;
  const area = (k: number) => (points[k]!.x - o.x) * (points[k + 1]!.y - o.y) - (points[k]!.y - o.y) * (points[k + 1]!.x - o.x);
  for (let k = 1; k + 1 < points.length; k++) if (Math.abs(area(k)) > Math.abs(most)) { most = area(k); i = k; }
  if (!most) return () => flat;
  const a = points[i]!, b = points[i + 1]!, ha = heights[i]! - heights[0]!, hb = heights[i + 1]! - heights[0]!;
  const gx = (ha * (b.y - o.y) - hb * (a.y - o.y)) / most, gy = (hb * (a.x - o.x) - ha * (b.x - o.x)) / most;
  return p => heights[0]! + gx * (p.x - o.x) + gy * (p.y - o.y);
}
