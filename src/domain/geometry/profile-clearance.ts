/**
 * The room a profile leaves above a level foot: how high an upright rectangle standing over a span can rise and stay
 * inside the outline. A door or window fits a shaped wall this way (studio/opening-fit.ts). One simple polygon in
 * (x, y) with y up, either winding; plain numbers, centimetres where it is used.
 */
import type { Vec } from './profile-polygon';

const EPS = 1e-6;

/** Whether `p` is inside the polygon (a point on the outline may count either way). */
export function containsPoint(points: readonly Vec[], p: Vec): boolean {
  let inside = false;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (p.y - a.y) * (b.x - a.x) / (b.y - a.y)) inside = !inside;
  });
  return inside;
}

/** How high a rectangle standing on `base` over the span (x0, x1) may reach inside the polygon: the lowest the outline
 * comes above the foot over that span. The foot may stand on the outline and the rectangle's sides may touch it (an
 * upright edge at x0 or x1). `base` itself when the foot is outside or an edge rises through it, so nothing fits. */
export function headroomAbove(points: readonly Vec[], x0: number, x1: number, base: number): number {
  if (!(x1 - x0 > EPS) || !containsPoint(points, { x: (x0 + x1) / 2, y: base + 1e-3 })) return base;
  let low = Infinity;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!, dx = b.x - a.x;
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < EPS) {
      // An upright edge: in the way only strictly inside the span.
      if (a.x <= x0 + EPS || a.x >= x1 - EPS) return;
    } else {
      // The part of the edge over the span; one that only touches it at a point is not in the way.
      const ta = (x0 - a.x) / dx, tb = (x1 - a.x) / dx;
      t0 = Math.max(0, Math.min(ta, tb)); t1 = Math.min(1, Math.max(ta, tb));
      if ((t1 - t0) * Math.abs(dx) < EPS) return;
    }
    const ya = a.y + (b.y - a.y) * t0, yb = a.y + (b.y - a.y) * t1;
    // On or under the foot it is the ground the rectangle stands on; rising through the foot, it leaves no room.
    if (Math.max(ya, yb) <= base + EPS) return;
    low = Math.min(low, Math.max(base, Math.min(ya, yb)));
  });
  return low;
}
