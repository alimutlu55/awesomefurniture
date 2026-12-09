import { isKitchen } from '../furniture/furniture-module';
import { HINGE_ENTRY } from '../hardware/hinges-hardware';
import { DEFAULT_BOARD_MM } from '../make/board-stock';
import { hasLegacyWholePieceStock, wardrobePanelThickness, type PanelStockDesign } from '../make/board-values';
import { resolveMaterials } from '../materials/configured-materials';
import { getDecor } from '../materials/decor-catalog';

/**
 * A piece's fronts: how thick they are and how far a closed door stands off the carcass. One source for the parameter,
 * the door layout, kitchen fronts, drawings, Make and the 3D view. Kept free of the parameter registry and hardware
 * limits (like back-values.ts) so every reader stays acyclic. Saved on the piece as `frontThickness`, in centimetres.
 */

/** The narrowest design the front's thickness depends on. */
export type FrontDesign = PanelStockDesign & {
  readonly doors?: string | undefined;
  readonly frontThickness?: number | undefined;
};

/** A front's thickness when the piece saves none and has no material to say: the hinge's thinnest door. Cm. */
const NO_MATERIAL_FRONT_CM = (HINGE_ENTRY.rules.boardThicknessMm.min ?? 16) / 10;
/** How far a closed door's middle stands in front of the carcass at least: the hinge's standoff. Cm. */
const HINGE_STANDOFF_CM = (HINGE_ENTRY.rules.clearanceMm.standoff ?? 12) / 10;
/** The bumper gap kept between the carcass's front edges and a closed door's back face, so a thick door clears. Cm. */
const BUMPER_CM = (HINGE_ENTRY.rules.clearanceMm.bumper ?? 3) / 10;

/** What the saved format and the domain accept for a front: 4 mm glass to a 5 cm framed or solid-wood door. Cm. */
export const FRONT_THICKNESS_CM = { min: .4, max: 5, step: .1 } as const;

const frontDecor = (d: FrontDesign) => getDecor(resolveMaterials(d).frontDecorId);

/** The front thickness this piece saved, in cm; none on an old whole-piece stock, whose carcass sets its doors. */
export const savedFrontThickness = (d: FrontDesign): number | undefined =>
  hasLegacyWholePieceStock(d) ? undefined : d.frontThickness;

/** The front thickness when the piece saves none: a kitchen unit's front material, else 18 mm; an old whole-piece stock's
 * carcass; another piece's front material unless its doors are glass over a wooden front; else the hinge's thinnest door.
 * Centimetres. */
export function frontThicknessFallback(d: FrontDesign): number {
  if (isKitchen(d)) return d.materials ? frontDecor(d).thicknessMm / 10 : DEFAULT_BOARD_MM / 10;
  if (hasLegacyWholePieceStock(d)) return wardrobePanelThickness(d);
  if (d.materials && (d.doors !== 'glass' || frontDecor(d).category === 'glass_mirror')) return frontDecor(d).thicknessMm / 10;
  return NO_MATERIAL_FRONT_CM;
}

/** The piece's front thickness: saved, else the fallback. Centimetres. */
export const frontThicknessOf = (d: FrontDesign) => savedFrontThickness(d) ?? frontThicknessFallback(d);

/** The door's standoff: how far its middle stands in front of the carcass (behind it when inset). The hinge's
 * clearances, never a setting (D5). Centimetres. */
export const doorStandoff = (t: number, inset: boolean) => inset ? -t / 2 : Math.max(HINGE_STANDOFF_CM, t / 2 + BUMPER_CM);
