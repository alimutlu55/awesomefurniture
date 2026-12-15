/**
 * Where a copy of a part inside a piece goes (Duplicate): it stands as its original does, never somewhere unrelated.
 * The rules every copy shares; a board's are in board-copy.ts, a fitting's in fitting-copy.ts. In order:
 *
 * 1. The next one along: as far from its original as the original is from what is before it (a shelf 30 cm up puts the
 *    next one 30 cm over it), past others of the same kind already there.
 * 2. The same place beside it: the same height in the next space of the bay, then in the nearest bay, right before left.
 * 3. The next one the other way: the distance from what is after the original, repeated back.
 * 4. The nearest open room that takes it.
 *
 * Pure: centimetres, section-local, heights above the base board.
 */
export interface Box { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
export interface Span { readonly lo: number; readonly hi: number }

/** Less than this apart is touching; an overlap thinner than this is none, as the wardrobe rules compare everywhere. */
export const EPS = .01;
export const NEAR = .05;
export const middle = (span: Span) => (span.lo + span.hi) / 2;
/** To the whole millimetre. */
export const millimetre = (cm: number) => Math.round(cm * 10) / 10;

/** A box seen along one axis: `lo`..`hi` along it, `from`..`to` across it. The same rules then serve a shelf (along: up)
 * and a divider (along: to the right). */
export interface Strip { readonly lo: number; readonly hi: number; readonly from: number; readonly to: number }
export type Axis = 'x' | 'y';
export const along = (axis: Axis, b: Box): Strip => axis === 'y' ? { lo: b.y0, hi: b.y1, from: b.x0, to: b.x1 } : { lo: b.x0, hi: b.x1, from: b.y0, to: b.y1 };

/** The open stretches across a band `lo`..`hi`, between `bounds`, among the parts that cross the band. */
export function openAcross(parts: readonly Strip[], lo: number, hi: number, bounds: Span): Span[] {
  let open: Span[] = [bounds];
  for (const p of parts) {
    if (p.lo >= hi - EPS || p.hi <= lo + EPS) continue;
    open = open.flatMap(s => p.to <= s.lo + EPS || p.from >= s.hi - EPS ? [s] : [{ lo: s.lo, hi: p.from }, { lo: p.to, hi: s.hi }]);
  }
  return open.filter(s => s.hi - s.lo > NEAR);
}

/** The parts in the way of a strip, nearest to its `lo` first. */
export const inTheWay = <P extends Strip>(parts: readonly P[], strip: Strip): P[] => parts
  .filter(p => p.lo < strip.hi - EPS && p.hi > strip.lo + EPS && p.from < strip.to - EPS && p.to > strip.from + EPS)
  .sort((a, b) => a.lo - b.lo);

/** Step 1 (`way` 1) and 3 (-1): the first free place `gap` past the original, or `gap` past the last of its like
 * standing in a row with it. Null once something else is in the way. `size`: how long it is along the axis. */
export function nextAlong<P extends Strip>(parts: readonly P[], original: Strip, gap: number, way: 1 | -1, alike: (part: P) => boolean, size = original.hi - original.lo): number | null {
  let edge = way > 0 ? original.hi : original.lo;
  for (let n = 0; n <= parts.length; n++) {
    const lo = way > 0 ? edge + gap : edge - gap - size;
    const reach = way > 0 ? { ...original, lo: edge, hi: lo + size } : { ...original, lo, hi: edge };
    const met = inTheWay(parts, reach), blocking = way > 0 ? met[0] : met[met.length - 1];
    if (!blocking) return lo;
    if (!alike(blocking)) return null;
    edge = way > 0 ? blocking.hi : blocking.lo;
  }
  return null;
}

/** The other bays, nearest first, right before left. */
export const otherBays = (bay: number, count: number): number[] => Array.from({ length: count }, (_, i) => i).filter(i => i !== bay)
  .sort((a, b) => Math.abs(a - bay) - Math.abs(b - bay) || b - a);
