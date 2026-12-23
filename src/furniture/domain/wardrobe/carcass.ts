import {
  horizontalDividerCenterOffset, horizontalDividerOrdinate, horizontalDividerUnderside,
  type PanelStockDesign, wardrobeDividerThickness, wardrobeItemThickness,
  wardrobePanelThickness, wardrobeShelfThickness,
} from '../../../catalogue/domain/make/board-values';
import { DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import type { EditorDivider } from '../../../design/domain/wardrobe/editor-design';
import type { InnerFrontFit } from './front-values';
import { NAIL_ENTRY } from '../../../catalogue/domain/hardware/connectors-hardware';
import { SHELF_PIN_ENTRY } from '../../../catalogue/domain/hardware/rails-supports-hardware';
import { plinthOf } from './plinth-values';
import {
  backFaceOf, type BackDesign, fittingSetbackOf, partitionSetbackFor, partitionSetbackOf,
  wardrobeBackThickness,
} from './back-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
export {
  backFaceOf, backFallbackMm, backLipOf, DEFAULT_BACK_LIP_MM, DEFAULT_BACK_MM, DEFAULT_FITTING_SETBACK_MM,
  DEFAULT_PARTITION_SETBACK_MM, fittingSetbackOf, savedBackThicknessMm, isGroovedBack, partitionSetbackFor, partitionSetbackOf,
  type BackDesign, wardrobeBackThickness,
} from './back-values';

export {
  DEFAULT_PLINTH_CM, DEFAULT_PLINTH_SETBACK_CM, hasPlinth, PIECE_STANDS, plinthOf, type PlinthDesign, savedPlinthHeight,
} from './plinth-values';
export {
  horizontalDividerCenterOffset, horizontalDividerOrdinate, horizontalDividerUnderside,
  type PanelStockDesign, wardrobeDividerThickness, wardrobeItemThickness,
  wardrobePanelThickness, wardrobeShelfThickness,
};

/** How a wardrobe carcass is built up, in centimetres: the one place every board deduction comes from.
 *
 * Height: the plinth (plinthOf, plinth-values.ts) carries the base board; the clear interior starts on the base
 * board at plinth + board and ends under the top boards (their vertical thickness grows with the slope,
 * see shapeBoards). Width: two side panels and one carcass-board-thick partition between bays (sectionWidths).
 * Depth, back to front (back-values.ts, each the piece's own): the back engages explicit rebates or grooves in
 * surrounding stock; a grooved back stands its lip in from the rear. The base reaches the rear and stops the partition
 * setback behind the front; partitions start at backFaceOf, but for one two grooved backs meet in, which reaches the rear; shelves start at backFaceOf and stop the fitting setback behind the front, plus door
 * intrusion. Intentional back/stock intersections are removed by recorded machining. */
export const supportsNailedBack = (studioCtx: StudioContext, design: PanelStockDesign) => wardrobeBackThickness(studioCtx, design) * 10 <= (NAIL_ENTRY.rules.boardThicknessMm.max ?? 8);
export function dividerBoardRect(studioCtx: StudioContext, design: PanelStockDesign, part: EditorDivider) {
  const thickness = wardrobeDividerThickness(studioCtx, design, part);
  if (part.orientation !== 'horizontal') return { x0: part.x! - thickness / 2, x1: part.x! + thickness / 2, y0: part.y0!, y1: part.y1! };
  // The stored ordinate keeps the original underside fixed when thickness changes.
  const y0 = horizontalDividerUnderside(part.y!);
  return { x0: part.x0!, x1: part.x1!, y0, y1: y0 + thickness };
}

const RAW_SHELF_SPAN = typeof SHELF_PIN_ENTRY.rules.maxSpanMm === 'object' ? SHELF_PIN_ENTRY.rules.maxSpanMm : { 18: 800, 25: 1000 };
/** The longest clear span between supports a shelf carries without bowing (decision D2), by board thickness: millimetres
 * of thickness to centimetres of span. */
export const SHELF_SPAN: Readonly<Record<number, number>> = Object.fromEntries(
  Object.entries(RAW_SHELF_SPAN).map(([thickMm, spanMm]) => [Number(thickMm), spanMm / 10]),
);
/**
 * The span for a board `thickness` centimetres thick, in centimetres to the whole millimetre below. A listed thickness
 * takes its listed span; one between two listed takes its place between their spans. Outside the list the span follows
 * the thickness in proportion from the nearest listed board (a beam under the same load per area keeps the same sag for
 * its span when both grow alike): a thinner board spans less than the thinnest listed, a thicker one more than the
 * thickest.
 */
export function shelfSpanFor(thickness: number): number {
  const listed = Object.keys(SHELF_SPAN).map(Number).sort((a, b) => a - b), mm = Math.round(thickness * 1e4) / 1e3;
  const first = listed[0]!, last = listed[listed.length - 1]!;
  const below = [...listed].reverse().find(t => t <= mm), above = listed.find(t => t >= mm);
  const span = below === undefined ? SHELF_SPAN[first]! * mm / first
    : above === undefined ? SHELF_SPAN[last]! * mm / last
    : above === below ? SHELF_SPAN[below]!
    : SHELF_SPAN[below]! + (SHELF_SPAN[above]! - SHELF_SPAN[below]!) * (mm - below) / (above - below);
  return Math.floor(span * 10 + 1e-6) / 10;
}
/** Height of the top face of the base board of a design: where its clear interior starts. */
export const interiorFloorOf = (studioCtx: StudioContext, design: PanelStockDesign & { unit?: string | undefined; plinthHeight?: number | undefined }) => plinthOf(design) + wardrobePanelThickness(studioCtx, design);
/** Height of the base board's top face on a piece with no board stock (the default board): where the clear interior starts. */
export const INTERIOR_FLOOR = plinthOf({}) + DEFAULT_BOARD_MM / 10;

/** A board running from the back board's face to `setback` behind the front edge of a cabinet `d` deep.
 * `z0`/`z1` are measured from the back (z = 0); `centre` is cabinet-centred, as the renderer places boards. */
export function boardDepth(d: number, setback: number, rearFace: number) {
  const z0 = rearFace, z1 = d - setback;
  return { z0, z1, depth: z1 - z0, centre: (z0 + z1) / 2 - d / 2 };
}
/** Shelves, fitting boards and the space a fitting may use. `inside` is depth the closed doors take from inside the
 * carcass (inset doors: door-fit.ts frontInside). */
export const fittingDepth = (d: number, inside: number, rearFace: number, setback: number) => boardDepth(d, setback + inside, rearFace);
/** How far the board over or under a drawer stops behind that drawer's own front, which closes over its edge: the
 * deeper shelf line would run into it. Centimetres. */
const BEHIND_INNER_FRONT = .1;
/** A drawer's own front inside the carcass (behind any doors): `thickness` thick (front-values.ts innerFrontThickness),
 * its face the fit's gap behind the front edge, and half the fit's reveal short of its space top and bottom, so stacked
 * drawers show one reveal between them and the stack half of one to the boards over and under it (front-values.ts
 * innerFrontFit). */
export function innerFront(d: number, y0: number, h: number, fit: InnerFrontFit, inside = 0, thickness = DEFAULT_BOARD_MM / 10) {
  const z1 = d - fit.gap - inside, z0 = z1 - thickness, edge = fit.reveal / 2;
  return { y0: y0 + edge, y1: y0 + h - edge, z0, z1, centre: (z0 + z1) / 2 - d / 2 };
}
/** The boards over and under a drawer, and a drawer stack's own side: they stop BEHIND_INNER_FRONT behind its front. */
export const besideInnerFrontDepth = (d: number, inside: number, rearFace: number, fit: InnerFrontFit, thickness = DEFAULT_BOARD_MM / 10) =>
  boardDepth(d, fit.gap + thickness + BEHIND_INNER_FRONT + inside, rearFace);
/** How far forward a board put in by hand comes: to `z1`, or behind the inner fronts that cover its edge, as a drawer's own
 * boards do. */
export const behindInnerFronts = (at: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }, z1: number,
  boards: readonly { readonly kind?: string | undefined; readonly overlay?: boolean | undefined; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number }[]) =>
  Math.min(z1, ...boards.filter(b => b.kind && !b.overlay && b.x0 < at.x1 && b.x1 > at.x0 && b.y0 < at.y1 && b.y1 > at.y0).map(b => b.z0 - BEHIND_INNER_FRONT));
/** Partitions between bays: from the back's face, which runs behind them. One that two grooved backs meet in runs to the rear
 * (back-construction.ts). `inside`: they stop further back, where sliding doors run past them (door-fit.ts
 * partitionInside); the base runs on to the front under the tracks. */
export const partitionDepthOf = (studioCtx: StudioContext, design: PanelStockDesign & { d: number; readonly doors?: string | undefined; readonly fronts?: { readonly style?: string | undefined } | undefined }, inside = 0) =>
  boardDepth(design.d, partitionSetbackFor(design) + inside, backFaceOf(studioCtx, design));
/** The base board's envelope: from the back's thickness to the partition setback behind the front, as cabinetBoards has
 * always cut it. Under a grooved back, Make's backBoards runs it on to the rear (back-construction.ts). */
export const baseDepthOf = (studioCtx: StudioContext, design: BackDesign & { d: number }) => boardDepth(design.d, partitionSetbackOf(design), wardrobeBackThickness(studioCtx, design));
/** Clear depth inside the carcass, from the back board to the front edge. */
export const interiorDepth = (studioCtx: StudioContext, design: BackDesign & { d: number }) => design.d - backFaceOf(studioCtx, design);
/** Outer cabinet depth that gives a fitting this usable depth (the inverse of fittingDepthOf with no doors). */
export const depthForFitting = (studioCtx: StudioContext, usable: number, design: BackDesign) => usable + backFaceOf(studioCtx, design) + fittingSetbackOf(design);
