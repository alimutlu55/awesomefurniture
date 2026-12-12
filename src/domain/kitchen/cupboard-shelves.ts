import type { EditorDesign, EditorItem, ShelfEntry } from '../wardrobe/editor-design';
import { fitting } from '../wardrobe/fittings';
import { interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { shelfHeights } from './kitchen-fronts';
import { seatHeight } from './kitchen-seats';
import { kitchenItemFrontRects } from './owned-fronts';
import { cabinetDoorLeaves } from '../wardrobe/door-layout';

/**
 * A Shelves fitting's shelves (C2, C4): shelf items on the fitting, the one reader for the drawings (piecefronts,
 * cabinetBoards, so Make, the engine and the cutting list) and the 3D view. A fitting holds shelves when it is built with
 * shelf supports (the fittings registry's `hardware`). Its shelves are saved on it as `shelves`, each shelf's height in
 * centimetres above the fitting's bottom; a shelf that is a structural board is saved as `{ at, held: 'fixed' }`, any
 * other rests on four pins and is adjusted up and down. One with none saved has them where they are placed for a new
 * cupboard (placedShelves: the one place `shelfHeights` is asked), which is where every Shelves fitting has had them.
 *
 * Each shelf is an item of its own in the editor: chosen as a board, added (Add item › Shelf), dragged, duplicated, made
 * fixed or adjustable and removed, down to none (shelfEdits below). The saved design writes every Shelves fitting's
 * shelves (withShelvesPlaced); a design opened keeps only those away from where they would be placed
 * (withPlacedShelvesUnset), so a Shelves fitting that grows or shrinks before its shelves are touched spreads them over its
 * new span as it always has.
 */
export const holdsShelves = (kind: string | undefined) => !!fitting(kind)?.hardware?.includes('shelfSupports');

/** How a shelf is held (one choice on every piece): on four pins, adjusted up and down, or fixed, a structural board
 * joined between the sides like the base. */
export type ShelfHold = 'pins' | 'fixed';
export const shelfAt = (s: ShelfEntry) => typeof s === 'number' ? s : s.at;
export const shelfHeld = (s: ShelfEntry): ShelfHold => typeof s === 'number' ? 'pins' : s.held;
const entry = (at: number, held: ShelfHold): ShelfEntry => held === 'pins' ? round(at) : { at: round(at), held };

/** Saved heights are kept to a micrometre. */
const round = (cm: number) => Math.round(cm * 1e4) / 1e4;
const SAME = 1e-3;

/** Where a new cupboard's shelves go over the span from `from` to `to`: about one every 34 cm. */
export const placedShelves = (from: number, to: number) => shelfHeights(from, to);

/** A fitting's shelves in its piece's frame: those it saves, within the span they share, else where they are placed.
 * `y0`: the fitting's bottom; `from`, `to`: the span its shelves share (over the fixed shelf it may stand on, to its top).
 * `index`: the shelf's place in the fitting's list. */
export function itemShelves(it: Pick<EditorItem, 'shelves'>, y0: number, from: number, to: number): { y: number; held: ShelfHold; index: number }[] {
  if (!it.shelves) return placedShelves(from, to).map((y, index) => ({ y, held: 'pins', index }));
  return it.shelves.map((s, index) => ({ y: y0 + shelfAt(s), held: shelfHeld(s), index })).filter(s => s.y > from + SAME && s.y < to - SAME);
}
/** The heights of a fitting's shelves (itemShelves). */
export const itemShelfHeights = (it: Pick<EditorItem, 'shelves'>, y0: number, from: number, to: number): number[] =>
  itemShelves(it, y0, from, to).map(s => s.y);

interface Span { readonly y0: number; readonly from: number; readonly to: number }
/** Each Shelves fitting of a piece with its bottom and the span its shelves share, by bay and index. */
export function shelfSpansOf(design: EditorDesign): (Span | null)[][] {
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(() => editing);
  const stock = wardrobePanelThickness(design), floor = interiorFloorOf(design) + stock;
  return (geometry.widths() as number[]).map((_, bay) => (geometry.computeLayout(bay) as { y0: number }[]).map((pos, j) => {
    const it = design.secs[bay]![j]!;
    return holdsShelves(it.k) ? { y0: pos.y0, from: pos.y0 + seatHeight(it.k, pos.y0, floor, stock), to: pos.y0 + it.h } : null;
  }));
}
/** The span a Shelves fitting's shelves share (its bottom, over the fixed shelf it may stand on, to its top), or null. */
export const shelfSpanOf = (design: EditorDesign, bay: number, index: number): Span | null => shelfSpansOf(design)[bay]?.[index] ?? null;

const withShelves = <T extends EditorDesign>(design: T, shelves: (it: EditorItem, span: Span) => ShelfEntry[] | undefined): T => {
  if (!design.secs.some(sec => sec.some(it => holdsShelves(it.k)))) return design;
  const spans = shelfSpansOf(design);
  return { ...design, secs: design.secs.map((sec, bay) => sec.map((it, j) => {
    const span = spans[bay]?.[j];
    if (!span) return it;
    const { shelves: _was, ...rest } = it, next = shelves(it, span);
    return next ? { ...rest, shelves: next } : rest;
  })) };
};

/** A fitting's shelves written where they are, each with how it is held, relative to its bottom. */
const written = (it: Pick<EditorItem, 'shelves'>, s: Span): ShelfEntry[] => itemShelves(it, s.y0, s.from, s.to).map(q => entry(q.y - s.y0, q.held));

/** The piece as it is saved: every Shelves fitting with its shelves written, where they are. */
export const withShelvesPlaced = <T extends EditorDesign>(design: T): T => withShelves(design, (it, s) => written(it, s));

/** The piece as it is opened: a Shelves fitting whose saved shelves are where they would be placed, all on pins, keeps
 * none, so its shelves follow its span; shelves moved from there, or fixed, stay. */
export const withPlacedShelvesUnset = <T extends EditorDesign>(design: T): T => withShelves(design, (it, s) => {
  if (!it.shelves) return undefined;
  const placed = placedShelves(s.from, s.to).map(y => y - s.y0);
  const same = placed.length === it.shelves.length && it.shelves.every((q, i) => shelfHeld(q) === 'pins' && Math.abs(placed[i]! - shelfAt(q)) < SAME);
  return same ? undefined : [...it.shelves];
});

/** The least clear room a shelf leaves above and below it, centimetres: a hand and a plate. */
export const SHELF_ROOM = 8;

/** A Shelves fitting's shelves changed (shelfEdits): its new list, or the reason it cannot. */
export type ShelfEdit = { readonly ok: true; readonly shelves: ShelfEntry[]; readonly index: number } | { readonly ok: false; readonly reason: string };

/**
 * What can be done to the shelves of the Shelves fitting `index` in bay `bay`, each giving the fitting's new list (its
 * shelves where they are, written as the saved design writes them) and the shelf to keep chosen; nothing is changed.
 * A shelf keeps SHELF_ROOM clear of the boards and shelves round it.
 */
export function shelfEdits(design: EditorDesign, bay: number, index: number) {
  const it = design.secs[bay]?.[index], span = shelfSpanOf(design, bay, index);
  const thick = wardrobeShelfThickness(design), gap = SHELF_ROOM + thick / 2;
  const now = (): { y: number; held: ShelfHold }[] => it && span ? itemShelves(it, span.y0, span.from, span.to) : [];
  const done = (list: { y: number; held: ShelfHold }[], keep: number): ShelfEdit => {
    const sorted = list.map((s, n) => ({ ...s, n })).sort((a, b) => a.y - b.y);
    return { ok: true, shelves: sorted.map(s => entry(s.y - span!.y0, s.held)), index: sorted.findIndex(s => s.n === keep) };
  };
  const none: ShelfEdit = { ok: false, reason: 'No shelves go here' };
  /** The middle of the largest room between the shelves, or null when none has room for another. */
  const roomFor = (list: { y: number }[], near?: number) => {
    const edges = [span!.from, ...list.map(s => s.y).sort((a, b) => a - b), span!.to], rooms: { mid: number; size: number }[] = [];
    for (let n = 0; n < edges.length - 1; n++) rooms.push({ mid: (edges[n]! + edges[n + 1]!) / 2, size: edges[n + 1]! - edges[n]! });
    const fits = rooms.filter(r => r.size >= 2 * gap);
    if (!fits.length) return null;
    const by = near === undefined ? (a: typeof rooms[number], b: typeof rooms[number]) => b.size - a.size
      : (a: typeof rooms[number], b: typeof rooms[number]) => Math.abs(a.mid - near) - Math.abs(b.mid - near) || b.size - a.size;
    return fits.sort(by)[0]!.mid;
  };
  return {
    /** A shelf more, in the middle of the largest room (Add item › Shelf). */
    add(): ShelfEdit {
      if (!it || !span) return none;
      const list = now(), y = roomFor(list);
      return y === null ? { ok: false, reason: 'No room for another shelf: each keeps ' + SHELF_ROOM + ' cm clear' } : done([...list, { y, held: 'pins' }], list.length);
    },
    /** A copy of shelf `n`, held as it is, in the room nearest it. */
    duplicate(n: number): ShelfEdit {
      const list = now(), q = list[n];
      if (!q) return none;
      const y = roomFor(list, q.y);
      return y === null ? { ok: false, reason: 'No room for another shelf: each keeps ' + SHELF_ROOM + ' cm clear' } : done([...list, { y, held: q.held }], list.length);
    },
    /** Shelf `n` moved as near `y` (the piece's frame) as the shelves and boards round it let it go. */
    move(n: number, y: number): ShelfEdit {
      const list = now(), q = list[n];
      if (!q || !Number.isFinite(y)) return none;
      const below = Math.max(span!.from, ...list.filter((s, k) => k !== n && s.y <= q.y).map(s => s.y)) + gap;
      const above = Math.min(span!.to, ...list.filter((s, k) => k !== n && s.y > q.y).map(s => s.y)) - gap;
      const to = Math.round(Math.max(below, Math.min(above, y)) * 10) / 10;
      return done(list.map((s, k) => k === n ? { ...s, y: to } : s), n);
    },
    /** Shelf `n` taken out; the shelves left stay where they are. */
    remove(n: number): ShelfEdit {
      const list = now();
      if (!list[n]) return none;
      return done(list.filter((_, k) => k !== n), -1);
    },
    /** Shelf `n` held on pins or fixed. */
    hold(n: number, held: ShelfHold): ShelfEdit {
      const list = now();
      if (!list[n]) return none;
      return done(list.map((s, k) => k === n ? { ...s, held } : s), n);
    },
  };
}

/** Whether a door of the piece closes the Shelves fitting `index` of bay `bay`, so a shelf is added behind it only with
 * the piece open (Add item › Shelf: with the piece open, or in an opening without a front). */
export function shelvesBehindDoor(design: EditorDesign, bay: number, index: number): boolean {
  if (design.doors === 'none') return false;
  const rect = kitchenItemFrontRects(design).find(r => r.bay === bay && r.index === index);
  if (!rect) return false;
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, widths = createWardrobeGeometry(() => editing).widths() as number[];
  const mid = { x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2 };
  return cabinetDoorLeaves(design, widths).some(l => l.x0 <= mid.x && l.x1 >= mid.x && l.y0 <= mid.y && l.y1 >= mid.y);
}
