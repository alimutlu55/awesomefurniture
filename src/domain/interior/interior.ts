import { fittingsShowFronts } from '../furniture/furniture';
import { wardrobeShelfThickness } from '../wardrobe/carcass';
import type { EditorDesign } from '../wardrobe/editor-design';
import { hasTrait } from '../wardrobe/fittings';

import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { fittingPanels, sectionDividerBoards, sectionUprights } from '../geometry/shared-board-spans';

/**
 * A piece's inside as it is built: boards, the products mounted between them, and the openings the boards leave, each
 * with what it is used for. The design saves its inside as fittings with a height (a stack of pitches) and loose boards;
 * this reads both as one thing, so a shelf is a board whoever put it there (Add item, Auto design, a fitting's own top),
 * and the room over it is an opening with a use, not a box of its own. Wardrobes and storage pieces; a kitchen unit's
 * inside is its fronts' (kitchen-fronts.ts). Centimetres: x from the bay's left inside face, y from the piece's bottom
 * (as `computeLayout` gives `y0` / `y1`).
 */
export interface Rect { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }

/** Whose board it is in the saved design: a loose board, or the top or bottom board of a fitting. */
export type BoardOwner = { readonly divider: number } | { readonly item: number; readonly edge: 'top' | 'bottom' };
/** A shelf board: it lies across the bay. */
export interface InteriorBoard extends Rect { readonly owner: BoardOwner }
/** An upright inside a bay: a loose divider, or the side a drawer stack runs on where it has no upright. */
export interface InteriorUpright extends Rect { readonly owner: { readonly divider: number } | { readonly item: number } }
/** A fitting with a body of its own (a drawer, a rail with the drop under it, a pull-out): `item` in the bay's list. */
export interface InteriorProduct extends Rect { readonly item: number; readonly kind: string }
/** What an opening is used for: the fitting that says so, the room it takes (clear of boards) and its pitch, the height
 * the fitting saves (from what it stands on to the top of the board over it; its least and most height are pitches). */
export interface InteriorUse extends Rect { readonly item: number; readonly kind: string; readonly purpose: string | undefined; readonly pitch: number }
/** The open room boards and products leave. `hMin` is its clear height at its lowest under a sloped top. */
export interface InteriorOpening extends Rect { readonly hMin: number; readonly uses: readonly InteriorUse[] }
export interface InteriorBay {
  readonly index: number;
  readonly width: number;
  readonly boards: readonly InteriorBoard[];
  readonly uprights: readonly InteriorUpright[];
  readonly products: readonly InteriorProduct[];
  readonly openings: readonly InteriorOpening[];
}

const EPS = .01;
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS;

/** The open rectangles left in `width` × [`floor`, `top`] by `solids`: rows between every solid's edges, each row's free
 * stretches, and stretches alike in consecutive rows joined (the way `sectionSpaces` reads free room). */
function openRects(width: number, floor: number, top: number, solids: readonly Rect[]): Rect[] {
  const clamp = (y: number) => Math.max(floor, Math.min(top, y));
  const ys = [...new Set([floor, top, ...solids.flatMap(q => [clamp(q.y0), clamp(q.y1)])])].sort((a, b) => a - b), regions: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (let n = 0; n < ys.length - 1; n++) {
    const y0 = ys[n]!, y1 = ys[n + 1]!;
    if (y1 - y0 < EPS) continue;
    const blocked = solids.filter(q => q.y0 < y1 - EPS && q.y1 > y0 + EPS).sort((a, b) => a.x0 - b.x0), gaps: [number, number][] = [];
    let x = 0;
    for (const q of blocked) {
      if (q.x0 > x + EPS) gaps.push([x, Math.min(width, q.x0)]);
      x = Math.max(x, q.x1);
    }
    if (x < width - EPS) gaps.push([x, width]);
    for (const [x0, x1] of gaps) {
      const previous = regions.find(q => Math.abs(q.x0 - x0) < EPS && Math.abs(q.x1 - x1) < EPS && Math.abs(q.y1 - y0) < EPS);
      if (previous) previous.y1 = y1; else regions.push({ x0, x1, y0, y1 });
    }
  }
  return regions;
}

/** Every bay of a wardrobe or storage piece, as built. A kitchen unit answers with no bays. */
export function interiorOf(design: EditorDesign): InteriorBay[] {
  if (fittingsShowFronts(design)) return [];
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(() => editing);
  const floor: number = geometry.interiorFloor(), shelf = wardrobeShelfThickness(design);
  return (geometry.widths() as number[]).map((width, index) => {
    const items = design.secs[index] ?? [], lay = geometry.computeLayout(index) as (Rect & { w: number; off: number })[];
    const loose = (design.dividers ?? []).map((d, n) => ({ d, n })).filter(q => q.d.i === index);
    const rects = loose.map(q => ({ ...(geometry.dividerRect(q.d) as Rect), orientation: q.d.orientation }));
    const panels = fittingPanels(lay.map((q, j) => ({ ...q, k: items[j]!.k, thickness: wardrobeShelfThickness(design, items[j]) })), floor,
      (x0, x1) => floor + geometry.ceilingTop(index, x0, x1), sectionDividerBoards(rects, floor), sectionUprights(width, rects, floor), shelf);
    const boards: InteriorBoard[] = [], uprights: InteriorUpright[] = [], products: InteriorProduct[] = [];
    loose.forEach(({ d, n }) => {
      const r = geometry.visibleRect(d) as Rect, at = { x0: r.x0, x1: r.x1, y0: floor + r.y0, y1: floor + r.y1 };
      if (d.orientation === 'horizontal') boards.push({ ...at, owner: { divider: n } }); else uprights.push({ ...at, owner: { divider: n } });
    });
    panels.forEach((p, j) => {
      for (const s of p.top) boards.push({ ...s, owner: { item: j, edge: 'top' } });
      for (const s of p.bottom) boards.push({ ...s, owner: { item: j, edge: 'bottom' } });
      for (const s of p.side) uprights.push({ ...s, owner: { item: j } });
    });
    lay.forEach((q, j) => { if (!hasTrait(items[j]!.k, 'opening')) products.push({ x0: q.x0, x1: q.x1, y0: q.y0, y1: q.y1, item: j, kind: items[j]!.k }); });
    // What an opening is for: the room an opening fitting takes clear of its own boards.
    const uses: InteriorUse[] = lay.flatMap((q, j) => {
      const it = items[j]!;
      if (!hasTrait(it.k, 'opening')) return [];
      const top = panels[j]!.top.length ? Math.max(...panels[j]!.top.map(s => s.y1 - s.y0)) : 0, bottom = panels[j]!.bottom.length ? Math.max(...panels[j]!.bottom.map(s => s.y1 - s.y0)) : 0;
      return [{ x0: q.x0, x1: q.x1, y0: q.y0 + bottom, y1: q.y1 - top, item: j, kind: it.k, purpose: it.purpose, pitch: q.y1 - q.y0 }];
    });
    const top = floor + (geometry.ih(index) as number);
    const openings = openRects(width, floor, top, [...boards, ...uprights, ...products]).map(q => {
      const y1 = Math.min(q.y1, floor + geometry.ceilingTop(index, q.x0, q.x1)), low = Math.min(y1, floor + geometry.ceilingIn(index, q.x0, q.x1));
      return { ...q, y1, hMin: Math.max(0, low - q.y0), uses: uses.filter(u => overlap(u, { ...q, y1 })) };
    }).filter(q => q.y1 - q.y0 > EPS);
    return { index, width, boards, uprights, products, openings };
  });
}

/** The opening a point lies in (bay coordinates, y from the piece's bottom), if any. */
export const openingAt = (bay: InteriorBay, x: number, y: number): InteriorOpening | undefined =>
  bay.openings.find(q => x >= q.x0 - EPS && x <= q.x1 + EPS && y >= q.y0 - EPS && y <= q.y1 + EPS);
