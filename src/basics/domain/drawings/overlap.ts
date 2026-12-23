import type { P } from './drawing';

/** Separating-axis penetration in drawing millimetres. Zero means separated or touching. */
export function overlapDepth(a: readonly P[], b: readonly P[], padding = 0): number {
  let depth = Infinity;
  for (const polygon of [a, b]) for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i]!, q = polygon[(i + 1) % polygon.length]!, x = q.y - p.y, y = p.x - q.x;
    const length = Math.hypot(x, y);
    if (length < .01) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const v of a) { const at = v.x * x + v.y * y; a0 = Math.min(a0, at); a1 = Math.max(a1, at); }
    for (const v of b) { const at = v.x * x + v.y * y; b0 = Math.min(b0, at); b1 = Math.max(b1, at); }
    const overlap = (Math.min(a1, b1) - Math.max(a0, b0)) / length + padding;
    if (overlap <= 0) return 0;
    depth = Math.min(depth, overlap);
  }
  return depth;
}

/** Convex swept sectors and rectangles; a touch at the closed face is not a collision. */
export function intersects(a: readonly P[], b: readonly P[]): boolean {
  return overlapDepth(a, b) > 1;
}
