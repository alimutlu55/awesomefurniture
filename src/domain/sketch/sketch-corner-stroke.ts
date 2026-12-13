import { CARCASS_CORNERS, type CarcassCorner } from '../wardrobe/shape/piece-corners';

/**
 * A corner drawn on the sketch (docs/sketch.md#rounded-corners): a stroke from a frame's side to its top (or its base),
 * across the corner between them, rounds that corner; its size is where the line leaves each board. A stroke into the
 * square corner itself, side to top, makes it square again. Read from the stroke alone, beside the drawing: the boards
 * and spaces stay rectangles (recognition knows no curves). World centimetres, y up.
 */
export interface StrokePoint { readonly x: number; readonly y: number }
/** The frame's outer box, its lowest corners at `bottom` (above a plinth frame's plinth, at the floor on legs); `floor`
 * where its sides end, when lower (a plinth frame's sides run down past the base): a curve drawn there is read too. */
export interface CornerFrame { readonly x0: number; readonly x1: number; readonly bottom: number; readonly y1: number; readonly floor?: number }
export type CornerStroke =
  | { readonly kind: 'round'; readonly at: CarcassCorner; readonly r: number }
  | { readonly kind: 'square'; readonly at: CarcassCorner }
  /** Begun on a board's outer face by a corner and heading across it: drawn as it goes, not yet a corner. */
  | { readonly kind: 'drawing'; readonly at: CarcassCorner };

/** The frame corner at `at`, and the directions into the piece from it. */
export function frameCorner(frame: CornerFrame, at: CarcassCorner): { x: number; y: number; dx: number; dy: number } {
  const left = at.endsWith('Left'), top = at.startsWith('top');
  return { x: left ? frame.x0 : frame.x1, y: top ? frame.y1 : frame.bottom, dx: left ? 1 : -1, dy: top ? -1 : 1 };
}

/**
 * What a stroke drawn so far is, if it is a corner. `reach`: how far from a board's outer face a point still lies on it
 * (a fingertip's on a touch screen). A stroke counts once it has gone across: its ends on the two faces of one corner,
 * each no farther along than half the frame's smaller size, and no more than twice as far along one as the other.
 */
export function readCornerStroke(path: readonly StrokePoint[], frame: CornerFrame, reach: number): CornerStroke | null {
  if (path.length < 2) return null;
  const longest = Math.min(frame.x1 - frame.x0, frame.y1 - frame.bottom) / 2;
  const read = (at: CarcassCorner, frame: CornerFrame): CornerStroke | null => {
    const c = frameCorner(frame, at);
    // In the corner's own frame: u along the top (or base) into the piece, v along the side.
    const local = path.map(p => ({ u: (p.x - c.x) * c.dx, v: (p.y - c.y) * c.dy }));
    const onSide = (q: { u: number; v: number }) => Math.abs(q.u) <= reach && q.v > reach && q.v <= longest;
    const onTop = (q: { u: number; v: number }) => Math.abs(q.v) <= reach && q.u > reach && q.u <= longest;
    const first = local[0]!, last = local.at(-1)!;
    const side = onSide(first) ? first : onSide(last) ? last : null, top = onTop(first) ? first : onTop(last) ? last : null;
    if (!side && !top) return null;
    // Every point within the corner's square: a stroke that runs off into the piece is a board, not a corner.
    const span = Math.max(side?.v ?? 0, top?.u ?? 0, ...local.map(q => Math.max(q.u, q.v)));
    if (span > longest + reach || local.some(q => q.u < -reach || q.v < -reach)) return null;
    if (!side || !top || side === top) {
      const begun = side ?? top!, now = last === begun ? first : last, du = Math.abs(now.u - begun.u), dv = Math.abs(now.v - begun.v);
      return Math.min(du, dv) > reach && Math.min(du, dv) > .35 * Math.max(du, dv) ? { kind: 'drawing', at } : null;
    }
    const a = side.v, b = top.u;
    if (Math.max(a, b) > 2 * Math.min(a, b)) return null;
    // Drawn into the square corner: the corner as it was before rounding.
    const nearest = Math.min(...local.map(q => Math.hypot(q.u, q.v)));
    if (nearest <= Math.max(reach, .15 * Math.min(a, b))) return { kind: 'square', at };
    return { kind: 'round', at, r: (a + b) / 2 };
  };
  const floor = frame.floor !== undefined && frame.floor < frame.bottom ? { ...frame, bottom: frame.floor } : null;
  for (const at of CARCASS_CORNERS) {
    const found = read(at, frame) ?? (floor && at.startsWith('bottom') ? read(at, floor) : null);
    if (found) return found;
  }
  return null;
}
