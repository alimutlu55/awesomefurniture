import type { EditorDesign, EditorDivider, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { itemName } from '../wardrobe/catalog.js';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { horizontalDividerOrdinate, wardrobePanelThickness, wardrobeShelfThickness } from '../../../catalogue/domain/make/board-values';
import { interiorOf, type InteriorBay, type InteriorBoard, type InteriorUpright, type Rect } from './interior';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A shelf board that an opening brings with it (the board over a room of folded clothes, the board a room stands on
 * where nothing else carries it), taken as the board it is: found under a point, and taken out.
 *
 * Taking a board out joins the two rooms it parted, and changes no other board. The joined room keeps a use where one
 * fits the heights set for the piece (the larger room's first); otherwise it is left free, which no height limits. A
 * board a product stands on stays, and the answer says which product. Nothing here moves a limit.
 */
export interface ShelfBoardRef { readonly bay: number; readonly item: number; readonly edge: 'top' | 'bottom' }

/** The open space a new shelf board needs, cm: itself with 15 clear above and below, and 25 of width. */
export const roomForShelf = (studioCtx: StudioContext, design: EditorDesign) => ({ w: 25, h: 30 + wardrobeShelfThickness(studioCtx, design) });
/** The least height of a partition, cm. */
export const PARTITION_LEAST = 15;
/** The least open space a partition is stood in, cm: a bay's least width on each side of it, and its own least height. */
export const roomForPartition = (studioCtx: StudioContext, design: EditorDesign) => ({ w: 2 * 25 + wardrobePanelThickness(studioCtx, design), h: PARTITION_LEAST });

export type ShelfBoardRemoval =
  | { readonly ok: true; readonly secs: EditorItem[]; readonly dividers: EditorDivider[];
      /** The fitting whose room the joined room now is, in `secs`; -1 where the room is left free. */
      readonly item: number;
      /** A point of the joined room (x from the bay's left inside face, y from the piece's bottom): where the board was. */
      readonly at: { readonly x: number; readonly y: number };
      /** Said when a use could not be kept. */
      readonly note?: string }
  | { readonly ok: false; readonly reason: string };

const EPS = .01, TOUCH = .05, SAME = .1;
/** A tap this far from a board's middle still means the board (cm), as a loose board's own hit box is 5 cm tall. */
const REACH = 2.5;
const tenth = (v: number) => Math.round(v * 10) / 10;
const fine = (v: number) => Math.round(v * 1000) / 1000;
const owns = (ref: ShelfBoardRef) => (b: InteriorBoard) => 'item' in b.owner && b.owner.item === ref.item && b.owner.edge === ref.edge;

/** The boards of `ref` in a bay as built: one, or several stretches where a loose board takes part of the line. */
export const shelfBoardsOf = (bay: InteriorBay | undefined, ref: ShelfBoardRef): InteriorBoard[] => bay?.boards.filter(owns(ref)) ?? [];
/** Whether the opening still brings that board with it. */
export const shelfBoardBuilt = (studioCtx: StudioContext, design: EditorDesign, ref: ShelfBoardRef): boolean => shelfBoardsOf(interiorOf(studioCtx, design)[ref.bay], ref).length > 0;

/** The shelf board of an opening under a point of bay `bay` (x from the bay's left inside face, y from the piece's
 * bottom): the nearest within reach. A product's own boards and loose boards are not answered here. `built` is the bay
 * as built, when the caller has it already. */
export function shelfBoardAt(studioCtx: StudioContext, design: EditorDesign, bay: number, x: number, y: number, built = interiorOf(studioCtx, design)[bay]): ShelfBoardRef | null {
  const items = design.secs[bay] ?? [];
  let best: ShelfBoardRef | null = null, off = Infinity;
  for (const b of built?.boards ?? []) {
    if (!('item' in b.owner) || !hasTrait(items[b.owner.item]!.k, 'opening') || x < b.x0 - EPS || x > b.x1 + EPS) continue;
    const away = Math.abs(y - (b.y0 + b.y1) / 2), onBoard = away <= (b.y1 - b.y0) / 2 + EPS;
    // Beside the board the reach is for a finger; a product standing there (a drawer's front) is what was touched.
    if (!onBoard && built!.products.some(q => x >= q.x0 && x <= q.x1 && y > q.y0 && y < q.y1)) continue;
    if (away <= Math.max((b.y1 - b.y0) / 2, REACH) && away < off) { off = away; best = { bay, item: b.owner.item, edge: b.owner.edge }; }
  }
  return best;
}

/** Whether every stretch of `b` lies along boards of `others` that sit on the same line (touching or overlapping it
 * across its thickness). `flip` reads uprights: the line is then an x, and the stretch a height. */
function covered(b: Rect, others: readonly Rect[], flip = false): boolean {
  const lo = (q: Rect) => flip ? q.x0 : q.y0, hi = (q: Rect) => flip ? q.x1 : q.y1, from = (q: Rect) => flip ? q.y0 : q.x0, to = (q: Rect) => flip ? q.y1 : q.x1;
  const along = others.filter(q => lo(q) <= hi(b) + TOUCH && hi(q) >= lo(b) - TOUCH && from(q) < to(b) - EPS && to(q) > from(b) + EPS).sort((p, q) => from(p) - from(q));
  let reached = from(b);
  for (const q of along) {
    if (from(q) > reached + SAME) return false;
    reached = Math.max(reached, to(q));
  }
  return reached >= to(b) - SAME;
}
const alike = (a: readonly Rect[], b: readonly Rect[], flip = false) => a.every(q => covered(q, b, flip)) && b.every(q => covered(q, a, flip));

/** Take the shelf board `ref` out of a design. The design is not changed: the answer carries the bay's fittings and the
 * loose boards as they would be. */
export function removeShelfBoard(studioCtx: StudioContext, design: EditorDesign, ref: ShelfBoardRef): ShelfBoardRemoval {
  const before = interiorOf(studioCtx, design)[ref.bay], sec = design.secs[ref.bay] ?? [], me = sec[ref.item], own = shelfBoardsOf(before, ref);
  if (!before || !me || !hasTrait(me.k, 'opening') || own.length !== 1) return { ok: false, reason: 'This shelf is part of the fitting it belongs to.' };
  const board = own[0]!, kept = before.boards.filter(b => b !== board);
  const geometry = createWardrobeGeometry(studioCtx, () => design), floor: number = geometry.interiorFloor();
  const lay = geometry.computeLayout(ref.bay) as (Rect & { relY0: number; relY1: number })[], at = lay[ref.item]!;
  // Every fitting stays where it stands: taking a board out must not let a stack close up.
  const pinned = sec.map((it, j) => ({ ...it, y: fine(lay[j]!.relY0) }));
  const across = (q: Rect) => q.x0 < at.x1 - EPS && at.x0 < q.x1 - EPS, same = (q: Rect) => Math.abs(q.x0 - at.x0) < SAME && Math.abs(q.x1 - at.x1) < SAME;
  const top = ref.edge === 'top';
  // What meets the board from its far side: fittings that touch it, or free room up (down) to the next thing.
  const touching = lay.map((_, k) => k).filter(k => k !== ref.item && across(lay[k]!) && Math.abs(top ? lay[k]!.y0 - at.y1 : lay[k]!.y1 - at.y0) < TOUCH);
  const one = touching.length === 1 && same(lay[touching[0]!]!) ? touching[0]! : -1;
  const loose = before.boards.filter(b => 'divider' in b.owner && across(b));
  const next = top
    ? Math.min(floor + (geometry.ceilingTop(ref.bay, at.x0, at.x1) as number), ...lay.filter((q, k) => k !== ref.item && across(q) && q.y0 >= at.y1 - TOUCH).map(q => q.y0), ...loose.filter(b => b.y0 >= at.y1 - TOUCH).map(b => b.y0))
    : Math.max(floor, ...lay.filter((q, k) => k !== ref.item && across(q) && q.y1 <= at.y0 + TOUCH).map(q => q.y1), ...loose.filter(b => b.y1 <= at.y0 + TOUCH).map(b => b.y1));
  const room = Math.max(0, top ? next - at.y1 : at.y0 - next);

  type Candidate = { secs: EditorItem[]; item: number; grown?: number; freed?: readonly number[] };
  /** The rooms of `keep` and `drop` as one, used as `keep`'s. */
  const joined = (keep: number, drop: number): Candidate => {
    const secs = pinned.map(it => ({ ...it }));
    secs[keep] = { ...secs[keep]!, h: tenth(sec[keep]!.h + sec[drop]!.h), y: fine(Math.min(lay[keep]!.relY0, lay[drop]!.relY0)) };
    secs.splice(drop, 1);
    const item = keep > drop ? keep - 1 : keep;
    return { secs, item, grown: item };
  };
  /** The opening's own room grown over the free room on the board's far side. */
  const filled = (): Candidate => {
    const secs = pinned.map(it => ({ ...it }));
    secs[ref.item] = { ...secs[ref.item]!, h: tenth(me.h + room), ...(top ? {} : { y: fine(at.relY0 - room) }) };
    return { secs, item: ref.item, grown: ref.item };
  };
  const without = (...drop: number[]): Candidate => ({ secs: pinned.filter((_, j) => !drop.includes(j)), item: -1, freed: drop });

  const candidates: Candidate[] = [];
  if (one >= 0 && hasTrait(sec[one]!.k, 'opening')) {
    // A use before a room left free on purpose, then the larger room's, then the lower one's.
    const rank = (j: number) => [sec[j]!.k === 'void' ? 1 : 0, -sec[j]!.h, lay[j]!.y0] as const;
    const [first, second] = [ref.item, one].sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1] || rank(a)[2] - rank(b)[2]) as [number, number];
    candidates.push(joined(first, second), joined(second, first), without(ref.item, one));
  } else {
    // A rail needs no board under it: its room reaches down over the opening's.
    if (one >= 0 && top && hasTrait(sec[one]!.k, 'hanging')) candidates.push(joined(one, ref.item));
    if (!touching.length && room > TOUCH) candidates.push(filled());
    candidates.push(without(ref.item));
  }

  const built = (studioCtx: StudioContext, secs: EditorItem[], dividers: EditorDivider[]) => {
    const made = { ...design, secs: design.secs.map((s, i) => i === ref.bay ? secs : s), dividers };
    const rules = createWardrobeGeometry(studioCtx, () => made);
    return { made, rules, bay: interiorOf(studioCtx, made)[ref.bay]! };
  };
  const uprights = (bay: InteriorBay): InteriorUpright[] => [...bay.uprights];
  let limit = '';
  for (const c of candidates) {
    let dividers = [...(design.dividers ?? [])], after = built(studioCtx, c.secs, dividers);
    if (c.grown !== undefined) {
      const it = c.secs[c.grown]!, most: number = after.rules.effectiveMax(it.k);
      if (it.h > most + EPS) { limit ||= `${itemName(it)}: ${tenth(most)} cm at most, so the room is left free.`; continue; }
    }
    if (c.freed) {
      // A room left free takes its fittings' other boards with it: they stay, as boards of their own.
      const lost = kept.filter(b => !covered(b, after.bay.boards));
      if (lost.some(b => !('item' in b.owner) || !c.freed!.includes(b.owner.item))) continue;
      const rooms = after.bay.openings;
      dividers = dividers.concat(lost.map(b => {
        const from = sec[(b.owner as { item: number }).item]!;
        const under = rooms.find(q => Math.abs(q.y1 - b.y0) < TOUCH && q.x0 < b.x1 - EPS && b.x0 < q.x1 - EPS), over = rooms.find(q => Math.abs(q.y0 - b.y1) < TOUCH && q.x0 < b.x1 - EPS && b.x0 < q.x1 - EPS);
        return { i: ref.bay, orientation: 'horizontal' as const, x0: fine(b.x0), x1: fine(b.x1), y: horizontalDividerOrdinate(fine(b.y0 - floor)),
          area: { x0: fine(b.x0), x1: fine(b.x1), y0: fine((under?.y0 ?? b.y0) - floor), y1: fine((over?.y1 ?? b.y1) - floor) },
          ...(from.thicknessMm !== undefined ? { thicknessMm: from.thicknessMm } : {}), ...(from.decorId !== undefined ? { decorId: from.decorId } : {}) };
      }));
      if (lost.length) after = built(studioCtx, c.secs, dividers);
    }
    if (!after.rules.sectionLayoutValid(ref.bay) || !alike(kept, after.bay.boards) || !alike(uprights(before), uprights(after.bay), true)) continue;
    return { ok: true, secs: c.secs, dividers, item: c.item, at: { x: (board.x0 + board.x1) / 2, y: (board.y0 + board.y1) / 2 }, ...(c.freed && limit ? { note: limit } : {}) };
  }
  const standing = touching.filter(k => !hasTrait(sec[k]!.k, 'opening') && !(top && hasTrait(sec[k]!.k, 'hanging')));
  if (top && standing.length) return { ok: false, reason: `${itemName(sec[standing[0]!]!)} stands on this shelf. Move or remove it first.` };
  if (touching.length > 1 || (touching.length === 1 && one < 0)) return { ok: false, reason: 'Fittings of different widths meet at this shelf. Resize or remove them first.' };
  return { ok: false, reason: 'This shelf holds the boards beside it. Remove them first.' };
}
