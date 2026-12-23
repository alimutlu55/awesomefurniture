import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { SHELF_PIN_ENTRY } from '../../../catalogue/domain/hardware/rails-supports-hardware';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** How a shelf board is held: on four pins, adjusted up and down, or fixed, a structural board joined between the sides. */
export type ShelfHold = 'pins' | 'fixed';

/**
 * Whether a loose shelf board can rest on pins (C4: a shelf is held on pins or fixed, one choice on every piece). A board
 * on pins is loose: nothing may stand on it or hang under it (a divider, a fitting whose board it is), and the boards
 * beside it run past it far enough for the row of pin holes either side of its height (SHELF_PIN_ENTRY's stations).
 * Centimetres, in the bay's frame as the geometry gives a divider's rectangle.
 */
type Rect = { x0: number; x1: number; y0: number; y1: number };
const NEAR = .6;

/** Why loose shelf board `index` cannot rest on pins, or null when it can. */
export function pinsRefusal(studioCtx: StudioContext, design: EditorDesign, index: number): string | null {
  const d = design.dividers?.[index];
  if (!d || d.orientation !== 'horizontal') return 'Only a shelf rests on pins';
  const editing = { ...design, sel: d.i, item: -1, divider: -1, space: null }, g = createWardrobeGeometry(studioCtx, () => editing);
  const r = g.dividerRect(d) as Rect, width = (g.widths() as number[])[d.i] ?? 0;
  const reach = Math.max(...(SHELF_PIN_ENTRY.drilling[0]?.stationsMm ?? [64]).map(Math.abs)) / 10 + 1;
  const across = (q: Pick<Rect, 'x0' | 'x1'>) => q.x0 < r.x1 - NEAR && q.x1 > r.x0 + NEAR;
  const uprights = (design.dividers ?? []).filter((q, n) => n !== index && q.i === d.i && q.orientation === 'vertical').map(q => g.dividerRect(q) as Rect);
  if (uprights.some(q => across(q) && (Math.abs(q.y0 - r.y1) < NEAR || Math.abs(q.y1 - r.y0) < NEAR))) return 'A divider stands on it or hangs under it: it stays fixed';
  const lay = g.computeLayout(d.i) as { x0: number; x1: number; relY0: number; relY1: number }[];
  if (lay.some(q => across(q) && (Math.abs(q.relY0 - r.y1) < NEAR || Math.abs(q.relY1 - r.y0) < NEAR))) return 'A fitting stands on it or hangs under it: it stays fixed';
  // A shelf made shorter has an end against nothing: it is fixed at its other end and held at the open one.
  const against = (x: number) => x < NEAR || x > width - NEAR || uprights.some(q => (Math.abs(q.x1 - x) < NEAR || Math.abs(q.x0 - x) < NEAR)
    && q.y0 < r.y1 + NEAR && q.y1 > r.y0 - NEAR);
  if (![r.x0, r.x1].every(against)) return 'A shelf made shorter has an open end: it stays fixed';
  // Each end against a board running past it by the pin row: the bay's side, or a divider.
  const ends = [r.x0, r.x1].every(x => x < NEAR || x > width - NEAR
    || uprights.some(q => (Math.abs(q.x1 - x) < NEAR || Math.abs(q.x0 - x) < NEAR) && q.y0 <= r.y0 - reach && q.y1 >= r.y1 + reach));
  return ends ? null : 'The boards beside it do not run past it far enough for its pin holes: it stays fixed';
}
