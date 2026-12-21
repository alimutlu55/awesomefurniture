import { isKitchen } from '../furniture/furniture-module';
import { hasLegacyWholePieceStock, type PanelStockDesign } from '../make/board-values';
import { constructionOf } from '../make/make-construction';
import { backMaking } from '../construction/back-methods';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The back of a carcass and how far boards stop behind the front: one source for the carcass, the parameters, drawings,
 * Make and the 3D view. Kept free of the parameter registry and hardware limits (like plinth-values.ts) so every reader
 * stays acyclic. Saved on `Construction` in whole millimetres; the readers below answer in centimetres.
 */
/** Platform values when the piece saves none. Millimetres, as saved on Construction. */
export const DEFAULT_BACK_MM = 6;
export const DEFAULT_BACK_LIP_MM = 6;
export const DEFAULT_PARTITION_SETBACK_MM = 5;
export const DEFAULT_FITTING_SETBACK_MM = 14;

export type BackDesign = PanelStockDesign;
type DoorsDesign = BackDesign & {
  readonly doors?: string | undefined;
  readonly fronts?: { readonly style?: string | undefined } | undefined;
};

/** The back this piece saved, in whole millimetres; none on an old whole-piece stock, whose carcass sets its back. */
export const savedBackThicknessMm = (studioCtx: StudioContext, d: BackDesign): number | undefined =>
  hasLegacyWholePieceStock(studioCtx, d) ? undefined : constructionOf(d).backThicknessMm;
/** The back when the piece saves none: an old whole-piece stock's own thickness (unchanged), else 6 mm. Millimetres. */
export const backFallbackMm = (studioCtx: StudioContext, d: BackDesign): number =>
  hasLegacyWholePieceStock(studioCtx, d) ? constructionOf(d).panelThicknessMm ?? DEFAULT_BACK_MM : DEFAULT_BACK_MM;
/** The back's finished thickness. Centimetres. */
export const wardrobeBackThickness = (studioCtx: StudioContext, d: BackDesign) => (savedBackThicknessMm(studioCtx, d) ?? backFallbackMm(studioCtx, d)) / 10;
/** How far a grooved back stands in from the rear edge of the boards around it. Centimetres. */
export const backLipOf = (d: BackDesign) => (constructionOf(d).backLipMm ?? DEFAULT_BACK_LIP_MM) / 10;
/** Whether the back slides into grooves, standing the lip in from the rear. */
export const isGroovedBack = (d: BackDesign) => backMaking(constructionOf(d).back).grooved;
/** Where the back's front face is, measured from the rear (z = 0): the back, plus the lip when grooved. Centimetres. */
export const backFaceOf = (studioCtx: StudioContext, d: BackDesign) => wardrobeBackThickness(studioCtx, d) + (isGroovedBack(d) ? backLipOf(d) : 0);
/** Where the base and partitions start, measured from the rear: 0 when they are grooved for the back (they run on
 * past it), else the back's thickness (a nailed back covers their rear edges). Centimetres. */
export const carcassRearFaceOf = (studioCtx: StudioContext, d: BackDesign) => isGroovedBack(d) ? 0 : wardrobeBackThickness(studioCtx, d);
/** How far the base and free-standing partitions stop behind the front. Centimetres. */
export const partitionSetbackOf = (d: BackDesign) => (constructionOf(d).partitionSetbackMm ?? DEFAULT_PARTITION_SETBACK_MM) / 10;
/** Hinged and glass doors clip onto partitions on the 37 mm line, so door-bearing partitions stay flush (unchanged rule).
 * A kitchen unit keeps its setback under its doors as under its fittings' own fronts: its carcass is built as before. */
export const partitionSetbackFor = (d: DoorsDesign) =>
  d.doors && d.doors !== 'none' && d.fronts?.style !== 'sliding' && !isKitchen(d) ? 0 : partitionSetbackOf(d);
/** How far shelves and fitting boards stop behind the front. Kitchen cupboard shelves have their own insets
 * (kitchen-shelves.ts), so a kitchen unit keeps the platform value. Centimetres. */
export const fittingSetbackOf = (d: BackDesign) =>
  isKitchen(d) ? DEFAULT_FITTING_SETBACK_MM / 10 : (constructionOf(d).fittingSetbackMm ?? DEFAULT_FITTING_SETBACK_MM) / 10;
