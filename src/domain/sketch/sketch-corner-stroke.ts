import { CARCASS_CORNERS, type CarcassCorner } from '../wardrobe/shape/piece-corners';

/**
 * A corner drawn on the sketch (docs/sketch.md#rounded-corners), read as a pen line on paper is: a curve drawn across a
 * frame's corner, from its side to its top (or its base), rounds that corner; its size is how far along each board the
 * line meets it. A line drawn into the square corner itself makes it square again. Forgiving as a hand is: the line may
 * begin or end a little off the boards, on the paper or past them into the piece, wobble, and run either way. Read from
 * the stroke alone, beside the drawing: the boards and spaces stay rectangles. World centimetres, y up.
 */
export interface StrokePoint { readonly x: number; readonly y: number }
/** The frame's outer box, its lowest corners at `bottom` (above a plinth frame's plinth, at the floor on legs); `floor`
 * where its sides end, when lower (a plinth frame's sides run down past the base): a curve drawn there is read too. */
export interface CornerFrame { readonly x0: number; readonly x1: number; readonly bottom: number; readonly y1: number; readonly floor?: number }
export type CornerStroke =
  | { readonly kind: 'round'; readonly at: CarcassCorner; readonly r: number }
  | { readonly kind: 'square'; readonly at: CarcassCorner }
  /** Begun by a corner and curving across it: a corner being drawn, not a board, though not yet finished. */
  | { readonly kind: 'drawing'; readonly at: CarcassCorner };

/** How far off a board's line (either side of it) a hand-drawn line still meets that board, at the least: centimetres. */
export const CORNER_STROKE_BAND_CM = 3;

/** The frame corner at `at`, and the directions into the piece from it. */
export function frameCorner(frame: CornerFrame, at: CarcassCorner): { x: number; y: number; dx: number; dy: number } {
  const left = at.endsWith('Left'), top = at.startsWith('top');
  return { x: left ? frame.x0 : frame.x1, y: top ? frame.y1 : frame.bottom, dx: left ? 1 : -1, dy: top ? -1 : 1 };
}

interface Local { readonly u: number; readonly v: number }

/** How far the line bows toward the corner (+) or away from it (-) from the chord between its ends, and that chord's length. */
function bowToCorner(local: readonly Local[]): { bow: number; chord: number } {
  const a = local[0]!, b = local.at(-1)!, du = b.u - a.u, dv = b.v - a.v, chord = Math.hypot(du, dv);
  if (chord < 1e-9) return { bow: 0, chord };
  const side = (q: Local) => ((q.u - a.u) * dv - (q.v - a.v) * du) / chord, corner = Math.sign(side({ u: 0, v: 0 })) || 1;
  const far = local.reduce((best, q) => Math.abs(side(q)) > Math.abs(side(best)) ? q : best, a);
  return { bow: side(far) * corner, chord };
}
/** The radius of the quarter circle, square to both boards, that passes through (u, v) on its corner side. */
const radiusThrough = (q: Local) => q.u + q.v + Math.sqrt(2 * q.u * q.v);
const median = (values: number[]) => { const sorted = [...values].sort((x, y) => x - y); return sorted[Math.floor(sorted.length / 2)]!; };

/**
 * What a stroke drawn so far is, if it is a corner. `reach`: how far off a board a point still lies on it at this zoom (a
 * fingertip's on a touch screen); never less than `CORNER_STROKE_BAND_CM`. A corner meets both boards (comes within the
 * band of each one's outer face) and bows toward the corner between them, as a curve does and a straight slanted drag (a
 * front) does not. Its size is the quarter circle its middle, about the corner's diagonal, passes through: so a line traced
 * down the side, round the corner and along the top in one go reads as the corner it rounds. Beyond half the frame's
 * smaller size a line must run along a board.
 */
export function readCornerStroke(path: readonly StrokePoint[], frame: CornerFrame, reach: number): CornerStroke | null {
  if (path.length < 2) return null;
  const band = Math.max(reach, CORNER_STROKE_BAND_CM), longest = Math.min(frame.x1 - frame.x0, frame.y1 - frame.bottom) / 2;
  const read = (at: CarcassCorner, frame: CornerFrame): CornerStroke | null => {
    const c = frameCorner(frame, at);
    // In the corner's own frame: u along the top (or base) into the piece, v along the side.
    const local = path.map(p => ({ u: (p.x - c.x) * c.dx, v: (p.y - c.y) * c.dy }));
    const onSide = (q: Local) => Math.abs(q.u) <= band, onTop = (q: Local) => Math.abs(q.v) <= band;
    // Within the corner's square, a little out on the paper allowed; farther along only on a board.
    if (local.some(q => q.u < -2 * band || q.v < -2 * band || (q.u > longest + band && !onTop(q)) || (q.v > longest + band && !onSide(q)))) return null;
    const { bow, chord } = bowToCorner(local);
    const side = local.filter(onSide), top = local.filter(onTop);
    const along = Math.max(0, ...side.map(q => q.v)), across = Math.max(0, ...top.map(q => q.u));
    if (along <= band || across <= band) {
      // Begun on (or by) one board and curving toward the corner: a corner on its way.
      const begun = local[0]!;
      return (onSide(begun) || onTop(begun)) && chord > 2 * band && bow > Math.max(band / 2, .1 * chord) ? { kind: 'drawing', at } : null;
    }
    // Drawn into the square corner: the corner as it was before rounding.
    if (Math.min(...local.map(q => Math.hypot(q.u, q.v))) <= band) return { kind: 'square', at };
    if (bow < .07 * chord) return null;
    // A hand runs its line a little off the boards' faces, out on the paper or in on the board: measured at its ends, where
    // they lie on a board, and the curve read as drawn from there.
    const ends = [local[0]!, local.at(-1)!], off = (pick: (q: Local) => number, on: (q: Local) => boolean) => ends.filter(on).map(pick)[0] ?? 0;
    const o = (off(q => q.u, onSide) + off(q => q.v, onTop)) / 2, moved = local.map(q => ({ u: q.u - o, v: q.v - o }));
    const middle = moved.filter(q => q.u > 0 && q.v > 0 && Math.abs(q.u - q.v) <= .5 * (q.u + q.v));
    const r = middle.length ? median(middle.map(radiusThrough)) : (Math.min(along, longest) + Math.min(across, longest)) / 2;
    return r <= longest + band ? { kind: 'round', at, r: Math.min(r, longest) } : null;
  };
  const floor = frame.floor !== undefined && frame.floor < frame.bottom ? { ...frame, bottom: frame.floor } : null;
  for (const at of CARCASS_CORNERS) {
    const found = read(at, frame) ?? (floor && at.startsWith('bottom') ? read(at, floor) : null);
    if (found) return found;
  }
  return null;
}
