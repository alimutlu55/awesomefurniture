/**
 * The open rooms of a rectangle with rectangular obstacles in it: what is free, cut into the largest open rectangles.
 *
 * The free area is everything inside the bounds that no obstacle covers. It is cut greedily: the largest open
 * rectangle (by area) is taken first, then the largest in what is left, until nothing is left. So every room is as
 * big as it can be given the rooms before it, no two rooms overlap, and together they cover the free area exactly.
 * A room is bounded only by obstacles and the bounds, never by where another obstacle happens to start or end
 * elsewhere in the rectangle: a column beside a stack of boards reaches from the board under it to the board over it.
 *
 * Exact: every edge is an obstacle's edge or the bound, unrounded. Edges closer than `EPS` are one edge (floating
 * point noise from adding thicknesses), and an obstacle overlapping a cell by less than `EPS` does not block it, as
 * the wardrobe rules compare everywhere. Units are the caller's (the wardrobe rules work in centimetres).
 */

export interface OpenRect { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }

/** Edges closer than this are one edge; an overlap thinner than this is none. A tenth of a millimetre in centimetres. */
const EPS = .01;

/** The distinct edges inside [lo, hi], sorted, with edges within EPS of the one before dropped. */
function edges(lo: number, hi: number, values: readonly number[]): number[] {
  const sorted = [lo, hi, ...values.map(v => Math.max(lo, Math.min(hi, v)))].sort((a, b) => a - b), out: number[] = [];
  for (const v of sorted) if (!out.length || v - out[out.length - 1]! >= EPS) out.push(v);
  // The bound wins over an edge within EPS of it.
  if (out.length > 1 && hi - out[out.length - 1]! < EPS) out[out.length - 1] = hi;
  return out;
}

/**
 * The open rooms in `bounds` around `obstacles`, largest first. Ties go to the taller, then the lower, then the
 * leftmost, so the result never depends on the order obstacles are given in.
 */
export function openRooms(bounds: OpenRect, obstacles: readonly OpenRect[]): OpenRect[] {
  if (bounds.x1 - bounds.x0 < EPS || bounds.y1 - bounds.y0 < EPS) return [];
  const xs = edges(bounds.x0, bounds.x1, obstacles.flatMap(q => [q.x0, q.x1]));
  const ys = edges(bounds.y0, bounds.y1, obstacles.flatMap(q => [q.y0, q.y1]));
  const nx = xs.length - 1, ny = ys.length - 1;
  // free[r][c]: the cell between xs[c]..xs[c+1] and ys[r]..ys[r+1] is covered by no obstacle.
  const free = Array.from({ length: ny }, (_, r) => Array.from({ length: nx }, (_, c) => !obstacles.some(q =>
    q.x0 < xs[c + 1]! - EPS && q.x1 > xs[c]! + EPS && q.y0 < ys[r + 1]! - EPS && q.y1 > ys[r]! + EPS)));
  const rooms: OpenRect[] = [];
  for (;;) {
    const best = largestOpen(xs, ys, free);
    if (!best) return rooms;
    for (let r = best.r0; r < best.r1; r++) for (let c = best.c0; c < best.c1; c++) free[r]![c] = false;
    rooms.push({ x0: xs[best.c0]!, x1: xs[best.c1]!, y0: ys[best.r0]!, y1: ys[best.r1]! });
  }
}

type Cells = { c0: number; c1: number; r0: number; r1: number };

/** The largest rectangle of free cells (by area in the caller's units), or null when no cell is free. For every left
 * column and every right column, the rows free across both are walked in runs: each run is a maximal open rectangle of
 * that width. O(columns² × rows). */
function largestOpen(xs: readonly number[], ys: readonly number[], free: readonly (readonly boolean[])[]): Cells | null {
  const nx = xs.length - 1, ny = ys.length - 1;
  let best: Cells | null = null, bestArea = 0, bestH = 0;
  const better = (cells: Cells, area: number, h: number): boolean => {
    if (!best) return true;
    if (Math.abs(area - bestArea) > 1e-9) return area > bestArea;
    if (Math.abs(h - bestH) > 1e-9) return h > bestH;
    if (cells.r0 !== best.r0) return cells.r0 < best.r0;
    return cells.c0 < best.c0;
  };
  for (let c0 = 0; c0 < nx; c0++) {
    // open[r]: every cell from c0 to the current right column is free in row r.
    const open = Array.from({ length: ny }, () => true);
    for (let c1 = c0 + 1; c1 <= nx; c1++) {
      let any = false;
      for (let r = 0; r < ny; r++) { open[r] = open[r]! && free[r]![c1 - 1]!; any ||= open[r]!; }
      if (!any) break;
      const w = xs[c1]! - xs[c0]!;
      for (let r0 = 0; r0 < ny;) {
        if (!open[r0]) { r0++; continue; }
        let r1 = r0;
        while (r1 < ny && open[r1]) r1++;
        const h = ys[r1]! - ys[r0]!, cells = { c0, c1, r0, r1 };
        if (better(cells, w * h, h)) { best = cells; bestArea = w * h; bestH = h; }
        r0 = r1;
      }
    }
  }
  return best;
}
