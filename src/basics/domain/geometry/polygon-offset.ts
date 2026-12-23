/**
 * Inward offsets of a closed 2D outline, each edge moved square to itself: a framed front's inner edge (Shaker, framed
 * infill, moulded borders, raised panels) on square, sloped and rounded leaves, and a shaped part's outline brought in
 * by the edge banding on each of its edges.
 */

export interface Point2 {
  readonly x: number;
  readonly y: number;
}

const EPS = 1e-6;
/** A corner that turns less than this is a step along a curve (a rounded corner drawn as a polyline), not a corner. */
const CURVE_TURN = 20 * Math.PI / 180;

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

interface Edge { readonly a: Point2; readonly dx: number; readonly dy: number; readonly nx: number; readonly ny: number }

/** Each edge of `ring` with its inward unit normal, whichever way the ring winds. */
function edgesOf(ring: readonly Point2[]): Edge[] {
  const orientation = signedArea(ring) >= 0 ? 1 : -1;
  return ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    return { a, dx, dy, nx: orientation * (-dy / len), ny: orientation * (dx / len) };
  });
}

function isConvex(edges: readonly Edge[]): boolean {
  const orientation = signedArea(edges.map(q => q.a)) >= 0 ? 1 : -1;
  return edges.every((e, i) => {
    const f = edges[(i + 1) % edges.length]!;
    return (e.dx * f.dy - e.dy * f.dx) * orientation >= -EPS;
  });
}

/** The edges moved in by their distances, each corner where the two lines beside it meet (a mitre). */
function mitred(ring: readonly Point2[], edges: readonly Edge[], dist: readonly number[]): Point2[] {
  const n = ring.length;
  return ring.map((v, i) => {
    const prev = edges[(i + n - 1) % n]!, curr = edges[i]!, dp = dist[(i + n - 1) % n]!, dc = dist[i]!;
    const det = prev.dx * curr.dy - prev.dy * curr.dx;
    if (Math.abs(det) <= 1e-9) return { x: v.x + curr.nx * dc, y: v.y + curr.ny * dc };
    const px = prev.a.x + prev.nx * dp, py = prev.a.y + prev.ny * dp;
    const rx = curr.a.x + curr.nx * dc - px, ry = curr.a.y + curr.ny * dc - py;
    const t = (rx * curr.dy - ry * curr.dx) / det;
    return { x: px + t * prev.dx, y: py + t * prev.dy };
  });
}

/** A convex outline cut back by each edge's line moved in (Sutherland–Hodgman): where an edge is shorter than the
 * offset (a tight curve under a wide frame) it drops out, rather than crossing its neighbours. */
function clipped(ring: readonly Point2[], edges: readonly Edge[], dist: readonly number[]): Point2[] {
  let out: Point2[] = [...ring];
  edges.forEach((e, i) => {
    const ox = e.a.x + e.nx * dist[i]!, oy = e.a.y + e.ny * dist[i]!;
    const side = (p: Point2) => (p.x - ox) * e.nx + (p.y - oy) * e.ny;
    const next: Point2[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length]!, sp = side(p), sq = side(q);
      if (sp >= 0) next.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); next.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }); }
    });
    out = next;
  });
  return cleanRing(out);
}

/**
 * Each edge of a simple closed outline moved square to itself into the outline by `distance(i)` (negative: out), the
 * corners mitred. Keeps the outline's winding and one point per corner, in order. For small distances, such as the edge
 * banding a shaped part is cut back by.
 */
export function offsetEdges(points: readonly Point2[], distance: (edge: number, a: Point2, b: Point2) => number): Point2[] {
  const ring = cleanRing(points);
  if (ring.length < 3) return ring;
  const edges = edgesOf(ring);
  return mitred(ring, edges, ring.map((a, i) => distance(i, a, ring[(i + 1) % ring.length]!)));
}

/**
 * A frame's inner edge: straight vertical edges brought in by `stile`, every other straight edge (top, bottom, a sloped
 * top) square to itself by `rail`, and the steps along a curve (a rounded corner) by the width between the two that the
 * curve's direction there gives, so the frame runs round the corner without narrowing the stile beside it. On a convex
 * outline a curve tighter than the frame closes up to a corner. Preserves the winding (CCW or CW).
 */
export function insetPolygon(points: readonly Point2[], stile: number, rail: number): Point2[] {
  const ring = cleanRing(points);
  const n = ring.length;
  if (n < 3) return ring;
  const edges = edgesOf(ring);
  const turn = (i: number) => {
    const p = edges[(i + n - 1) % n]!, c = edges[i % n]!;
    return Math.abs(Math.atan2(p.dx * c.dy - p.dy * c.dx, p.dx * c.dx + p.dy * c.dy));
  };
  const dist = edges.map((e, i) => turn(i) < CURVE_TURN && turn(i + 1) < CURVE_TURN
    ? Math.hypot(stile * e.nx, rail * e.ny)
    : Math.abs(e.dx) <= EPS ? stile : rail);
  const out = mitred(ring, edges, dist);
  // An edge the offset turns back on itself has collapsed: the mitred outline would cross itself.
  const collapsed = out.some((p, i) => {
    const q = out[(i + 1) % n]!, e = edges[i]!;
    return (q.x - p.x) * e.dx + (q.y - p.y) * e.dy <= 0;
  });
  if (!collapsed || !isConvex(edges)) return out;
  const cut = clipped(ring, edges, dist);
  return cut.length >= 3 ? cut : out;
}
