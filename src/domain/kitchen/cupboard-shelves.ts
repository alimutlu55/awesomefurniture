import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import { fitting } from '../wardrobe/fittings';
import { interiorFloorOf, wardrobePanelThickness } from '../wardrobe/carcass';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { shelfHeights } from './kitchen-fronts';
import { seatHeight } from './kitchen-seats';

/**
 * Where a Shelves fitting's adjustable shelves are (C2): the one reader for the drawings (piecefronts, cabinetBoards, so
 * Make, the engine and the cutting list) and the 3D view. A fitting holds shelves when it is built with shelf supports
 * (the fittings registry's `hardware`). Its shelves are saved on it as `shelves`, each shelf's height in centimetres above
 * the fitting's bottom; one with none saved has them where `shelfHeights` places them over its span (about one every
 * 34 cm), which is where every Shelves fitting has had them.
 *
 * The saved design writes every Shelves fitting's shelves (withShelvesPlaced, when a project is saved); a design opened
 * keeps only those away from where they would be placed (withPlacedShelvesUnset), so a Shelves fitting that grows or
 * shrinks spreads its shelves over its new span as it always has.
 */
export const holdsShelves = (kind: string | undefined) => !!fitting(kind)?.hardware?.includes('shelfSupports');

/** Saved heights are kept to a micrometre. */
const round = (cm: number) => Math.round(cm * 1e4) / 1e4;
const SAME = 1e-3;

/** The heights of a fitting's shelves in its piece's frame: those it saves, within the span they share, else where they
 * are placed by default. `y0`: the fitting's bottom; `from`, `to`: the span its shelves share (over the fixed shelf it may
 * stand on, to its top). */
export function itemShelfHeights(it: Pick<EditorItem, 'shelves'>, y0: number, from: number, to: number): number[] {
  if (!it.shelves) return shelfHeights(from, to);
  return it.shelves.map(s => y0 + s).filter(y => y > from + SAME && y < to - SAME);
}

/** Each Shelves fitting of a piece with its bottom and the span its shelves share, by bay and index. */
function shelfSpans(design: EditorDesign) {
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(() => editing);
  const stock = wardrobePanelThickness(design), floor = interiorFloorOf(design) + stock;
  return (geometry.widths() as number[]).map((_, bay) => (geometry.computeLayout(bay) as { y0: number }[]).map((pos, j) => {
    const it = design.secs[bay]![j]!;
    return holdsShelves(it.k) ? { y0: pos.y0, from: pos.y0 + seatHeight(it.k, pos.y0, floor, stock), to: pos.y0 + it.h } : null;
  }));
}

const withShelves = <T extends EditorDesign>(design: T, shelves: (it: EditorItem, span: { y0: number; from: number; to: number }) => number[] | undefined): T => {
  if (!design.secs.some(sec => sec.some(it => holdsShelves(it.k)))) return design;
  const spans = shelfSpans(design);
  return { ...design, secs: design.secs.map((sec, bay) => sec.map((it, j) => {
    const span = spans[bay]?.[j];
    if (!span) return it;
    const { shelves: _was, ...rest } = it, next = shelves(it, span);
    return next ? { ...rest, shelves: next } : rest;
  })) };
};

/** The piece as it is saved: every Shelves fitting with its shelves written, where they are. */
export const withShelvesPlaced = <T extends EditorDesign>(design: T): T =>
  withShelves(design, (it, s) => itemShelfHeights(it, s.y0, s.from, s.to).map(y => round(y - s.y0)));

/** The piece as it is opened: a Shelves fitting whose saved shelves are where they would be placed keeps none, so its
 * shelves follow its span; shelves moved from there stay. */
export const withPlacedShelvesUnset = <T extends EditorDesign>(design: T): T => withShelves(design, (it, s) => {
  if (!it.shelves) return undefined;
  const placed = shelfHeights(s.from, s.to).map(y => y - s.y0);
  return placed.length === it.shelves.length && placed.every((y, i) => Math.abs(y - it.shelves![i]!) < SAME) ? undefined : [...it.shelves];
});
