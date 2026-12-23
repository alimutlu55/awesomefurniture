import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { backFaceOf, type BackDesign } from '../wardrobe/back-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A kitchen cupboard's adjustable shelves (B14): how far each stops from the back's face, the carcass's front edge and
 * each side. One source for the drawings (cabinetBoards, so Make, the engine and the cutting list) and the 3D view.
 * Saved on `Construction` in whole millimetres; the readers answer in centimetres. Kept free of the parameter registry
 * (like back-values.ts). Their heights are kitchen-fronts.ts shelfHeights; their thickness the shelfThickness parameter.
 */

/** A kitchen shelf's insets when the piece saves none. Millimetres. */
const SHELF_FIT_FALLBACK_MM = {
  /** From the back's face: 14 mm in front of today's 6 mm nailed back puts the shelf 2 cm from the carcass's rear. */
  backGap: 14,
  /** From the carcass's front edge, so the shelf clears the door's hinges and bumpers. */
  frontInset: 40,
  /** Each side, so the shelf drops onto its pins. */
  sideGap: 5,
} as const;

/** A kitchen shelf's insets, in centimetres. */
export interface KitchenShelfFit {
  /** How far the shelf stands in front of the back's face. */
  readonly backGap: number;
  /** How far the shelf stops behind the carcass's front edge. */
  readonly frontInset: number;
  /** The gap each side, to the side panels or a partition. */
  readonly sideGap: number;
}

/** A kitchen shelf's insets in whole millimetres: saved, else the platform's. */
export function kitchenShelfFitMm(d: BackDesign): KitchenShelfFit {
  const c = constructionOf(d);
  return {
    backGap: c.kitchenShelfBackGapMm ?? SHELF_FIT_FALLBACK_MM.backGap,
    frontInset: c.kitchenShelfFrontInsetMm ?? SHELF_FIT_FALLBACK_MM.frontInset,
    sideGap: c.kitchenShelfSideGapMm ?? SHELF_FIT_FALLBACK_MM.sideGap,
  };
}

/** A kitchen shelf's insets. Centimetres. */
export function kitchenShelfFit(d: BackDesign): KitchenShelfFit {
  const mm = kitchenShelfFitMm(d);
  return { backGap: mm.backGap / 10, frontInset: mm.frontInset / 10, sideGap: mm.sideGap / 10 };
}

/** A shelf across the space from `x0` to `x1` of a unit `d.d` deep: its width (x) and its depth from the rear (z = 0).
 * Centimetres. */
export function kitchenShelfSpan(studioCtx: StudioContext, d: BackDesign & { readonly d: number }, x0: number, x1: number) {
  const fit = kitchenShelfFit(d);
  return { x0: x0 + fit.sideGap, x1: x1 - fit.sideGap, z0: backFaceOf(studioCtx, d) + fit.backGap, z1: d.d - fit.frontInset };
}
