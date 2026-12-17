/**
 * Exact inward perpendicular polygon offset for framed cabinet fronts (Shaker, framed infill, moulded borders, raised
 * panels) on both rectangular and sloped/attic door outlines.
 *
 * Vertical edges (`|dx| <= EPS`) offset inward by `stile`; horizontal and sloped top/bottom edges offset inward along
 * their true inward unit normal by `rail`, intersecting consecutive offset lines cleanly at mitered corners.
 */

export interface Point2 {
  readonly x: number;
  readonly y: number;
}

const EPS = 1e-6;

function cleanRing(points: readonly Point2[]): Point2[] {
  const out: Point2[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > EPS) out.push({ x: p.x, y: p.y });
  }
  if (out.length > 2) {
    const first = out[0]!, last = out[out.length - 1]!;
    if (Math.hypot(first.x - last.x, first.y - last.y) <= EPS) out.pop();
  }
  return out;
}

function signedArea(pts: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/**
 * Inward offset of a simple closed 2D polygon: vertical edges inset by `stile`, non-vertical edges (horizontal and
 * sloped roof edges) inset perpendicularly by `rail`. Preserves input winding order (CCW or CW).
 */
export function insetPolygon(points: readonly Point2[], stile: number, rail: number): Point2[] {
  const ring = cleanRing(points);
  const n = ring.length;
  if (n < 3) return ring;

  const orientation = signedArea(ring) >= 0 ? 1 : -1;

  interface OffsetLine {
    readonly px: number;
    readonly py: number;
    readonly dx: number;
    readonly dy: number;
    readonly nx: number;
    readonly ny: number;
    readonly dist: number;
  }

  const lines: OffsetLine[] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i]!, b = ring[(i + 1) % n]!;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    const nx = orientation * (-dy / len), ny = orientation * (dx / len);
    const dist = Math.abs(dx) <= EPS ? stile : rail;
    lines.push({ px: a.x + nx * dist, py: a.y + ny * dist, dx, dy, nx, ny, dist });
  }

  const out: Point2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = lines[(i + n - 1) % n]!;
    const curr = lines[i]!;
    const det = prev.dx * curr.dy - prev.dy * curr.dx;
    if (Math.abs(det) <= 1e-9) {
      const v = ring[i]!;
      out.push({ x: v.x + curr.nx * curr.dist, y: v.y + curr.ny * curr.dist });
      continue;
    }
    const rx = curr.px - prev.px, ry = curr.py - prev.py;
    const t = (rx * curr.dy - ry * curr.dx) / det;
    out.push({ x: prev.px + t * prev.dx, y: prev.py + t * prev.dy });
  }
  return out;
}
