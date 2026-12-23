/** Where a fitting that is carried over a piece's front would go (editor-gestures.js previewAt): the section the pointer is
 * over, and there the fitting it would swap with or the free place it would stand at, lined up with what is round it. */
import { autoGuideTranslation, type SmartGuide } from './smart-guides';

interface Point { readonly x: number; readonly y: number }
interface Rect { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** A fitting by its section and its place in it. */
interface Slot { readonly i: number; readonly j: number }

/** The inside of a piece on its front: from its middle, and from the floor (cm). */
export interface Inside { readonly xL: number; readonly xR: number; readonly yB: number; readonly yT: number }
/** The pointer held inside the piece, the section it is over (`to`) and that section's left side. */
export interface PointerPlace { readonly px: number; readonly py: number; readonly to: number; readonly bayL: number }
/** A fitting held over the front, and how far off its middle the pointer holds it. */
export interface CarriedItem { readonly from: Slot; readonly width: number; readonly height: number; readonly offsetX: number; readonly offsetY: number }

/** A move as the piece's rules answer it (wardrobe-rules/movement.js): where every fitting then stands, or why it cannot be. */
export interface MovePlan { readonly valid: boolean; readonly reason: string; readonly index?: number; readonly layouts?: Readonly<Record<number, readonly Rect[]>> }
interface MoveRules {
  computeLayout(section: number): readonly Rect[];
  planItemMove(from: Slot, to: number, slot: number, swap: boolean): MovePlan;
  planFreeMove(from: Slot, to: number, want: Point, options: { free: boolean }): MovePlan;
}

/** The pointer is held inside the wardrobe interior, so the item stops at the borders instead of following the pointer out.
 * More than 30 cm outside is the cancel zone (`to` is -1). The gaps between sections snap to the nearest section.
 * @param widths how wide each of the piece's `bays` sections is, with a board of `stock` between two of them */
export function pointerPlace(p: Point | null, { xL, xR, yB, yT }: Inside, widths: readonly number[], bays: number, stock: number): PointerPlace {
  const px = p ? Math.max(xL, Math.min(xR, p.x)) : 0, py = p ? Math.max(yB, Math.min(yT, p.y)) : 0;
  let to = -1, bayL = xL, best = Infinity;
  if (!p || Math.max(xL - p.x, p.x - xR, yB - p.y, p.y - yT) > 30) return { px, py, to, bayL };
  for (let i = 0, l = xL; i < bays; l += widths[i]! + stock, i++) {
    const gap = Math.max(l - px, px - (l + widths[i]!), 0);
    if (gap < best - 1e-9) {
      best = gap;
      to = i;
      bayL = l;
    }
  }
  return { px, py, to, bayL };
}

/** A swap with the fitting under the pointer, in a section `bay` wide. */
export function swapMove(rules: MoveRules, item: CarriedItem, at: PointerPlace, bay: number): MovePlan {
  const slot = swapSlot(rules.computeLayout(at.to), ownPlace(item, at), item.width, bay, { x: at.px - item.offsetX - at.bayL, y: at.py });
  return slot === undefined ? { valid: false, reason: 'Point at another item to swap. Both items must fit their new sections.' } : rules.planItemMove(item.from, at.to, slot, true);
}
/** Its own place in the section the pointer is over; -1 where it comes from another. */
const ownPlace = (item: CarriedItem, at: PointerPlace) => item.from.i === at.to ? item.from.j : -1;

/** The fitting of a section that stands at the pointer's height and beside which the carried one would stand at the left, in
 * the middle or at the right of the section, whichever is nearest; of several the nearest across. */
function swapSlot(layout: readonly Rect[], own: number, width: number, bay: number, at: Point): number | undefined {
  /** Its middle, and its left side, at each of the three. */
  const choices: [number, number][] = [[width / 2, 0], [bay / 2, (bay - width) / 2], [bay - width / 2, bay - width]];
  choices.sort((a, b) => Math.abs(at.x - a[0]) - Math.abs(at.x - b[0]));
  const x0 = choices[0]![1], x1 = x0 + width;
  const candidates = layout.map((q, j) => ({ q, j })).filter(({ q, j }) => j !== own && at.y >= q.y0 && at.y <= q.y1 && x0 < q.x1 - .01 && q.x0 < x1 - .01);
  candidates.sort((a, b) => Math.abs(at.x - (a.q.x0 + a.q.x1) / 2) - Math.abs(at.x - (b.q.x0 + b.q.x1) / 2));
  return candidates[0]?.j;
}

/** To the place under the pointer. `floor`: the inside's floor. */
export function freeMove(rules: MoveRules, item: CarriedItem, at: PointerPlace, floor: number): MovePlan {
  return rules.planFreeMove(item.from, at.to, { x: at.px - item.offsetX - at.bayL - item.width / 2, y: at.py - item.offsetY - item.height / 2 - floor }, { free: true });
}

/** What a carried fitting lines up with: the guides round the place it would stand at (`own`: its place in that section, or
 * -1), how near it must come to them, and the drag, which keeps those it has caught. */
export interface Catching {
  guides(rect: Rect, own: number): readonly SmartGuide[];
  tolerance(): number;
  readonly drag: { held?: Set<string> } | null;
}
/** A free move to the lines beside it; as it is where it meets none, or cannot stand on them. It catches what its guide
 * shows and keeps it as it is let go. */
export function linedUpMove(rules: MoveRules, item: CarriedItem, at: PointerPlace, floor: number, plan: MovePlan, { guides, tolerance, drag }: Catching): MovePlan {
  const rect = plan.layouts?.[at.to]?.[plan.index!];
  if (!rect) return plan;
  const near = tolerance();
  if (drag && !drag.held) drag.held = new Set();
  const d = autoGuideTranslation(guides(rect, ownPlace(item, at)), ['x', 'y', 'z'], near, drag?.held);
  if (!(Math.hypot(d.x, d.y) > 1e-6)) return plan;
  const aligned = rules.planFreeMove(item.from, at.to, { x: rect.x0 + d.x, y: rect.y0 - floor + d.y }, { free: true });
  return aligned.valid ? aligned : plan;
}
