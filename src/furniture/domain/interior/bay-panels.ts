import type { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { fittingPanels, sectionDividerBoards, sectionUprights } from '../geometry/shared-board-spans';
import { wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';
import { overlayDrawerFront } from '../wardrobe/drawer-fronts';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
type Geometry = ReturnType<typeof createWardrobeGeometry>;
/** A fitting as its bay lays it out: `off` and `w` along the bay, heights from the piece's bottom. */
export interface LaidFitting { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly w: number; readonly off: number }
export type FittingPanels = ReturnType<typeof fittingPanels>[number];

/**
 * A bay's fittings as laid out (`lay`) and the boards and front height each brings with it (`panels`,
 * shared-board-spans.ts), both by the fitting's place in the bay: what the boards cut (cabinetBoards) and the piece's inside
 * (interior.ts) read. Centimetres, x in the bay, y from the floor.
 */
export function bayPanels(studioCtx: StudioContext, design: EditorDesign, geometry: Geometry, bay: number): { readonly lay: readonly LaidFitting[]; readonly panels: readonly FittingPanels[] } {
  const items = design.secs[bay] ?? [], lay = geometry.computeLayout(bay) as LaidFitting[], floor: number = geometry.interiorFloor();
  const rects = geometry.sectionDividers(bay).map(q => ({ ...geometry.dividerRect(q), orientation: q.orientation }));
  const panels = fittingPanels(lay.map((q, j) => ({ ...q, k: items[j]!.k, thickness: wardrobeShelfThickness(studioCtx, design, items[j]) })), floor,
    (x0, x1) => floor + geometry.ceilingTop(bay, x0, x1), sectionDividerBoards(rects, floor), sectionUprights(geometry.widths()[bay]!, rects, floor),
    wardrobeShelfThickness(studioCtx, design), b => geometry.boardUnder(bay, b));
  return { lay, panels };
}

/** The overlay front of the drawer laid at `pos` in the bay whose inside starts `bayLeft` from the piece's left face, over
 * what is round it there (drawer-fronts.ts overlayDrawerFront), `thickness` thick. */
export function overlayFrontAt(studioCtx: StudioContext, design: EditorDesign, geometry: Geometry, bay: number, bayLeft: number, pos: LaidFitting, panel: FittingPanels, thickness: number) {
  const stock = wardrobePanelThickness(studioCtx, design), floor: number = geometry.interiorFloor(), x0 = bayLeft + pos.off, x1 = x0 + pos.w;
  return overlayDrawerFront(studioCtx, design, { x0, x1, y0: panel.front.y0, y1: panel.front.y1, atLeft: Math.abs(x0 - stock) < .05, atRight: Math.abs(x1 - (design.w - stock)) < .05,
    floor, ceiling: floor + geometry.ceilingTop(bay, pos.off, pos.off + pos.w), under: panel.bottom.length > 0, over: panel.top.length > 0, stock }, thickness);
}
