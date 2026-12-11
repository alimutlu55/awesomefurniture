/**
 * Moving the top or bottom edge of a fitting. An edge between two fittings is one line, as the board between two spaces
 * is one board: moving it makes the fitting on one side taller and the one on the other side lower by the same amount.
 *
 * - Growing uses the gap first; then every fitting in the way gives way, down to its own least height. A board, the base
 *   and the top of the piece never move.
 * - Shrinking takes a fitting that touched the edge with it, up to that fitting's own most height and to whatever else
 *   it rests on or hangs under; a fitting that stood off the edge stays where it is.
 * - The dragged fitting keeps to its own least and most height; a height it already has outside them stays reachable, so
 *   taking a handle never changes a size.
 * - What stopped the edge is returned with it (`stop`), so the editor can say why.
 *
 * Pure: centimetres in the cabinet's frame (heights include the interior floor), x from the bay's left side for the
 * obstacles and from the cabinet's for the fitting (`bayL` between them), as `itemGeom` and `resizeObstacles` give them.
 */

/** Something in the bay: a board (fixed) or a fitting (with the least and most height it takes). */
export interface EdgeObstacle {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  /** A fitting's least height; absent for a board, which never gives way. */
  readonly minH?: number | undefined;
  /** A fitting's most height. */
  readonly maxH?: number | undefined;
}
/** The fitting whose edge moves. */
export interface EdgeGeom {
  readonly x0: number; readonly x1: number; readonly bayL: number; readonly y0: number; readonly y1: number; readonly h: number;
  /** The underside of the piece's top over the fitting. Absent: `freeTop` above it, else nothing above. */
  readonly roomTop?: number | undefined;
  readonly freeTop?: number | undefined;
}
/** Why an edge went no further: the fitting's own most or least height, the top or base of the piece, a board, or the
 * fitting `index` beside it, which is at its least height `limit`. Centimetres. */
export type EdgeStop =
  | { readonly why: 'most' | 'least'; readonly limit: number }
  | { readonly why: 'top' | 'base' | 'board' }
  | { readonly why: 'neighbour'; readonly index: number; readonly limit: number };
/** Another fitting the edge moved: its new height, and its new bottom above the base board where that moved. */
export interface EdgeMove { readonly index: number; readonly h: number; readonly y?: number }
export interface VerticalEdgeTarget {
  h: number;
  /** Where the bottom stands above the base board, when the bottom edge is what moved. */
  y?: number;
  others?: EdgeMove[];
  stop?: EdgeStop;
}

const EPS = .01;
/** Two edges this close are one edge (cm). */
const TOUCH = .05;
const tenth = (v: number) => Math.round(v * 10) / 10;
const fine = (v: number) => Math.round(v * 1000) / 1000;
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const across = (a: Pick<EdgeObstacle, 'x0' | 'x1'>, b: Pick<EdgeObstacle, 'x0' | 'x1'>) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS;
const height = (q: EdgeObstacle) => q.y1 - q.y0;
/** The least and most a fitting in the way takes: its limits, or the height it already has outside them. */
const least = (q: EdgeObstacle) => Math.min(q.minH!, height(q));
const most = (q: EdgeObstacle) => Math.max(q.maxH ?? Infinity, height(q));

/**
 * Where the top or bottom edge of fitting `index` comes to rest when it is moved by `delta` (up is positive), with what
 * it moves and what stopped it. `floor` is the interior floor's height in the cabinet's frame.
 */
export function resolveVerticalEdge(g: EdgeGeom, edge: 'top' | 'bottom', delta: number, obstacles: readonly EdgeObstacle[], index: number,
  minH: number, maxH: number, floor: number): VerticalEdgeTarget {
  const own = { x0: g.x0 - g.bayL, x1: g.x1 - g.bayL }, smallest = Math.min(minH, g.h), largest = Math.max(maxH, g.h);
  const beside = obstacles.map((q, j) => ({ q, j })).filter(({ q, j }) => j !== index && across(q, own));
  /** What else a fitting that follows the edge rests on (`under`) or hangs under: the nearest other thing there. */
  const held = (q: EdgeObstacle, j: number, under: boolean) => obstacles.reduce((at, r, k) =>
    k === j || k === index || !across(r, q) ? at : under ? (r.y1 <= q.y0 + EPS ? Math.max(at, r.y1) : at) : (r.y0 >= q.y1 - EPS ? Math.min(at, r.y0) : at),
  under ? -Infinity : Infinity);
  const others: EdgeMove[] = [];
  let stop: EdgeStop | undefined;

  if (edge === 'top') {
    const above = beside.filter(({ q }) => q.y0 >= g.y1 - EPS);
    let cap = g.roomTop ?? (g.freeTop === undefined ? Infinity : g.y1 + g.freeTop), why: EdgeStop = { why: 'top' };
    for (const { q, j } of above) {
      const at = q.minH === undefined ? q.y0 : q.y1 - least(q);
      if (at < cap - EPS) { cap = at; why = q.minH === undefined ? { why: 'board' } : { why: 'neighbour', index: j, limit: tenth(least(q)) }; }
    }
    if (g.y0 + largest < cap - EPS) { cap = g.y0 + largest; why = { why: 'most', limit: largest }; }
    const want = tenth(g.h + delta), h = clamp(want, smallest, Math.max(g.h, g.h + fine(cap - g.y1))), top = g.y0 + h;
    if (want > h + EPS) stop = why;
    else if (want < h - EPS) stop = { why: 'least', limit: smallest };
    for (const { q, j } of above) {
      if (q.minH === undefined) continue;
      if (h > g.h && q.y0 < top - EPS) others.push({ index: j, y: fine(top - floor), h: fine(q.y1 - top) });
      else if (h < g.h && Math.abs(q.y0 - g.y1) < TOUCH) {
        const bottom = Math.max(top, q.y1 - most(q), held(q, j, true));
        if (bottom < q.y0 - EPS) others.push({ index: j, y: fine(bottom - floor), h: fine(q.y1 - bottom) });
      }
    }
    return { h, ...(others.length ? { others } : {}), ...(stop ? { stop } : {}) };
  }

  const below = beside.filter(({ q }) => q.y1 <= g.y0 + EPS);
  let cap = floor, why: EdgeStop = { why: 'base' };
  for (const { q, j } of below) {
    const at = q.minH === undefined ? q.y1 : q.y0 + least(q);
    if (at > cap + EPS) { cap = at; why = q.minH === undefined ? { why: 'board' } : { why: 'neighbour', index: j, limit: tenth(least(q)) }; }
  }
  if (g.y1 - largest > cap + EPS) { cap = g.y1 - largest; why = { why: 'most', limit: largest }; }
  const want = tenth(g.y0 + delta), bottom = clamp(want, Math.min(cap, g.y0), g.y1 - smallest);
  if (want < bottom - EPS) stop = why;
  else if (want > bottom + EPS) stop = { why: 'least', limit: smallest };
  for (const { q, j } of below) {
    if (q.minH === undefined) continue;
    if (bottom < g.y0 && q.y1 > bottom + EPS) others.push({ index: j, h: fine(bottom - q.y0) });
    else if (bottom > g.y0 && Math.abs(q.y1 - g.y0) < TOUCH) {
      const top = Math.min(bottom, q.y0 + most(q), held(q, j, false));
      if (top > q.y1 + EPS) others.push({ index: j, h: fine(top - q.y0) });
    }
  }
  return { h: g.y1 - bottom, y: bottom - floor, ...(others.length ? { others } : {}), ...(stop ? { stop } : {}) };
}

const cm = (v: number) => `${tenth(v)} cm`;
/** What to tell someone whose drag, key or typed size was stopped: `name` is the fitting they are sizing, `other` the
 * fitting in its way. One short sentence. */
export function edgeStopText(stop: EdgeStop, name: string, other = 'The fitting beside it'): string {
  switch (stop.why) {
    case 'most': return `${name}: ${cm(stop.limit)} at most.`;
    case 'least': return `${name}: ${cm(stop.limit)} at least.`;
    case 'top': return 'That is the top of the piece.';
    case 'base': return 'That is the base of the piece.';
    case 'board': return 'A shelf board is in the way. Move the board first.';
    case 'neighbour': return `${other} is at its smallest, ${cm(stop.limit)}.`;
  }
}
