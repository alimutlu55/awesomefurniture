import { constructionOf, validShelfThickness, type Construction } from '../make/make-construction';
import type { EditorDivider } from './editor-design';
import { HINGE_ENTRY } from '../hardware/hinges-hardware';
import { NAIL_ENTRY } from '../hardware/connectors-hardware';
import { RAIL_ENTRY, SHELF_PIN_ENTRY } from '../hardware/rails-supports-hardware';
import { PANEL, PLINTH } from './catalog.js';
import { kitchenUnit } from '../kitchen/kitchen-units';

/** How a wardrobe carcass is built up, in centimetres: the one place every board deduction comes from.
 *
 * Height: the plinth (PLINTH) carries the base board (PANEL); the clear interior starts on the base
 * board at PLINTH + PANEL and ends under the top boards (their vertical thickness grows with the slope,
 * see shapeBoards). Width: two side panels and one PANEL-thick partition between bays (sectionWidths).
 * Depth, back to front: the 6 mm back engages explicit rebates or grooves in surrounding stock.
 * Grooves have a 6 mm rear lip. The base reaches the rear and stops PARTITION_SETBACK behind the
 * front; shelves start at backFaceOf and stop FITTING_SETBACK behind the front, plus door intrusion.
 * Intentional back/stock intersections are removed by recorded machining. */
export const BACK_PANEL = .6;
export const BACK_REAR_LIP = .6;
export interface PanelStockDesign { product?: string | undefined; construction?: Partial<Construction> | undefined }
/** Legacy backs remain thin until a whole wardrobe stock is specified. */
export const wardrobeBackThickness = (design: PanelStockDesign) =>
  design.product === 'kitchen' ? BACK_PANEL : (constructionOf(design).panelThicknessMm ?? BACK_PANEL * 10) / 10;
export const supportsNailedBack = (design: PanelStockDesign) => wardrobeBackThickness(design) * 10 <= (NAIL_ENTRY.rules.boardThicknessMm.max ?? 8);
export const backFaceOf = (design: PanelStockDesign) => wardrobeBackThickness(design) + (constructionOf(design).back === 'grooved' ? BACK_REAR_LIP : 0);
export const PARTITION_SETBACK = .5;
/** Hinged and glass doors clip onto partitions on the same 37 mm line as outer gables, so door-bearing partitions run flush to the front. */
export const partitionSetbackFor = (design: { readonly doors?: string | undefined; readonly fronts?: { readonly style?: string | undefined } | undefined }) =>
  design.doors && design.doors !== 'none' && design.fronts?.style !== 'sliding' ? 0 : PARTITION_SETBACK;
export const FITTING_SETBACK = 1.4;
export const wardrobePanelThickness = (design: PanelStockDesign) =>
  design.product === 'kitchen' ? PANEL : (constructionOf(design).panelThicknessMm ?? PANEL * 10) / 10;
export const wardrobeItemThickness = (design: PanelStockDesign, part?: { thicknessMm?: number | undefined }) =>
  design.product !== 'kitchen' && part?.thicknessMm !== undefined && validShelfThickness(part.thicknessMm)
    ? part.thicknessMm / 10 : wardrobePanelThickness(design);
/** A fitting or explicit board can override its wardrobe's stock. Centimetres. */
export function wardrobeShelfThickness(design: PanelStockDesign, part?: { thicknessMm?: number | undefined }): number {
  if (design.product === 'kitchen') return PANEL;
  const selected = part?.thicknessMm, construction = constructionOf(design);
  return (selected !== undefined && validShelfThickness(selected)
    ? selected : construction.shelfThicknessMm ?? construction.panelThicknessMm ?? PANEL * 10) / 10;
}
export const wardrobeDividerThickness = (design: PanelStockDesign, part: EditorDivider) =>
  part.orientation === 'horizontal' || part.thicknessMm !== undefined ? wardrobeShelfThickness(design, part) : wardrobePanelThickness(design);
export function dividerBoardRect(design: PanelStockDesign, part: EditorDivider) {
  const thickness = wardrobeDividerThickness(design, part);
  if (part.orientation !== 'horizontal') return { x0: part.x! - thickness / 2, x1: part.x! + thickness / 2, y0: part.y0!, y1: part.y1! };
  // The stored ordinate keeps the original underside fixed when thickness changes.
  const y0 = part.y! - PANEL / 2;
  return { x0: part.x0!, x1: part.x1!, y0, y1: y0 + thickness };
}

const RAW_SHELF_SPAN = typeof SHELF_PIN_ENTRY.rules.maxSpanMm === 'object' ? SHELF_PIN_ENTRY.rules.maxSpanMm : { 18: 800, 25: 1000 };
/** The longest clear span between supports a shelf carries without bowing (decision D2), by board thickness: millimetres
 * of thickness to centimetres of span. */
export const SHELF_SPAN: Readonly<Record<number, number>> = Object.fromEntries(
  Object.entries(RAW_SHELF_SPAN).map(([thickMm, spanMm]) => [Number(thickMm), spanMm / 10]),
);
/** The span for a board `thickness` centimetres thick: the thickest listed board it is at least as thick as, or the
 * thinnest listed one. Centimetres. */
export function shelfSpanFor(thickness: number): number {
  const listed = Object.keys(SHELF_SPAN).map(Number).sort((a, b) => a - b), mm = thickness * 10 + 1e-6;
  return SHELF_SPAN[[...listed].reverse().find(t => t <= mm) ?? listed[0]!]!;
}
/** The clear fitting depth a side-facing hanging rail needs for clothes on hangers (decision D3). Centimetres. */
export const MIN_HANGING_DEPTH = (RAIL_ENTRY.rules.minCarcassDepthMm ?? 530) / 10;
/** Height of the base board's top face: where the clear interior starts. */
export const INTERIOR_FLOOR = PLINTH + PANEL;
/** The plinth under a carcass: 8 cm, except for a unit that hangs on a wall (a kitchen wall unit), whose bottom board is
 * its lower edge. Everything vertical in the engine starts from this, so a wall unit has no dead space under its floor. */
export const plinthOf = (design: { product?: string | undefined; unit?: string | undefined; plinthHeight?: number | undefined }) =>
  design.product === 'kitchen' ? (kitchenUnit(design.unit).elevation > 0 || kitchenUnit(design.unit).installation === 'end-panel' ? 0 : design.plinthHeight ?? PLINTH) : PLINTH;
/** Height of the top face of the base board of a design: where its clear interior starts. */
export const interiorFloorOf = (design: PanelStockDesign & { unit?: string | undefined; plinthHeight?: number | undefined }) => plinthOf(design) + wardrobePanelThickness(design);

/** A board running from the back board's face to `setback` behind the front edge of a cabinet `d` deep.
 * `z0`/`z1` are measured from the back (z = 0); `centre` is cabinet-centred, as the renderer places boards. */
export function boardDepth(d: number, setback: number, rearFace = BACK_PANEL) {
  const z0 = rearFace, z1 = d - setback;
  return { z0, z1, depth: z1 - z0, centre: (z0 + z1) / 2 - d / 2 };
}
/** Shelves, fitting boards and the space a fitting may use. `inside` is depth the closed doors take from inside the
 * carcass (inset doors: door-layout.ts frontInside). */
export const fittingDepth = (d: number, inside = 0, rearFace = BACK_PANEL) => boardDepth(d, FITTING_SETBACK + inside, rearFace);
/** The reveal between two stacked drawer fronts: the hinge registry's front reveal (3 mm), as between doors and kitchen
 * fronts. Centimetres. */
export const INNER_FRONT_REVEAL = (HINGE_ENTRY.rules.clearanceMm.reveal ?? 3) / 10;
/** A drawer's own front inside the carcass (behind any doors): PANEL thick, its face INNER_FRONT_GAP behind the front
 * edge, and half INNER_FRONT_REVEAL short of its space top and bottom, so stacked drawers show one reveal between them and
 * the stack half of one to the boards over and under it. The board over or under a drawer stops 1 mm behind that front,
 * which closes over its edge: the deeper shelf line would run into it. */
export const INNER_FRONT_GAP = .3;
export function innerFront(d: number, y0: number, h: number, inside = 0, thickness = PANEL) {
  const z1 = d - INNER_FRONT_GAP - inside, z0 = z1 - thickness, edge = INNER_FRONT_REVEAL / 2;
  return { y0: y0 + edge, y1: y0 + h - edge, z0, z1, centre: (z0 + z1) / 2 - d / 2 };
}
export const besideInnerFrontDepth = (d: number, inside = 0, rearFace = BACK_PANEL, thickness = PANEL) => boardDepth(d, INNER_FRONT_GAP + thickness + .1 + inside, rearFace);
/** Partitions between bays and the base board. `inside`: depth partitions stop further back, where sliding doors run past
 * them (door-layout.ts partitionInside); the base runs on to the front under the tracks. */
export const partitionDepthOf = (design: PanelStockDesign & { d: number; readonly doors?: string | undefined; readonly fronts?: { readonly style?: string | undefined } | undefined }, inside = 0) =>
  boardDepth(design.d, partitionSetbackFor(design) + inside, constructionOf(design).back === 'grooved' ? 0 : wardrobeBackThickness(design));
export const partitionDepth = (d: number, inside = 0, rearFace = BACK_PANEL) => boardDepth(d, PARTITION_SETBACK + inside, rearFace);
/** Clear depth inside the carcass, from the back board to the front edge. */
export const interiorDepth = (d: number) => d - BACK_PANEL;
/** Outer cabinet depth that gives a fitting this usable depth (the inverse of fittingDepth). */
export const depthForFitting = (usable: number) => usable + BACK_PANEL + FITTING_SETBACK;

/** A wardrobe door leaf hung over the carcass: its thickness when no decor says otherwise, and how far its middle stands
 * in front of the carcass's front edges. The gaps round it are its fronts' reveal (front-styles.ts, door-layout.ts).
 * Centimetres. */
export const DOOR = {
  thickness: (HINGE_ENTRY.rules.boardThicknessMm.min ?? 16) / 10,
  standoff: (HINGE_ENTRY.rules.clearanceMm.standoff ?? 12) / 10,
  /** Fixed bumper gap between carcass front edge and closed door back face (from HINGE_ENTRY), preserved for thick doors. */
  gap: (HINGE_ENTRY.rules.clearanceMm.bumper ?? 3) / 10,
} as const;

/** A hanging rail: its centre sits RAIL_DROP below the top of the fitting's clear space, so hanger hooks
 * clear the board above; garments hang from RAIL_RADIUS below the centre. */
export const RAIL_DROP = (RAIL_ENTRY.rules.clearanceMm.topDrop ?? 60) / 10;
export const RAIL_RADIUS = (RAIL_ENTRY.rules.clearanceMm.side ?? 12) / 10;
