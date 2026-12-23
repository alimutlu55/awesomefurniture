import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { HANDLE_HEIGHT_MM } from '../../../catalogue/domain/hardware/handles-hardware';
import { HINGE_ENTRY } from '../../../catalogue/domain/hardware/hinges-hardware';
import { DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import {
  hasLegacyWholePieceStock, hasStockBackedRole, wardrobeItemThickness, wardrobePanelThickness, type PanelStockDesign,
} from '../../../catalogue/domain/make/board-values';
import { defaultMaterials, resolveMaterials, type LegacyFinish } from '../../../catalogue/domain/materials/configured-materials';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A piece's fronts: how thick they are and how far a closed door stands off the carcass. One source for the parameter,
 * the door layout, kitchen fronts, drawings, Make and the 3D view. Kept free of the parameter registry and hardware
 * limits (like back-values.ts) so every reader stays acyclic. Saved on the piece as `frontThickness`, in centimetres.
 * The reveal round the fronts (`fronts.reveal`), a drawer's own front behind the doors and the door handle's height are
 * read here too (B49): the reveal in mm on the fronts, the others in whole mm on the piece's construction.
 */

/** The narrowest design the front's thickness depends on. */
export type FrontDesign = PanelStockDesign & {
  readonly doors?: string | undefined;
  readonly frontThickness?: number | undefined;
};

/** A front's thickness when the piece saves none and has no material to say: the hinge's thinnest door. Cm. */
const NO_MATERIAL_FRONT_CM = (HINGE_ENTRY.rules.boardThicknessMm.min ?? 16) / 10;
/** The front thickness of a piece with no materials and none saved (a new piece before the studio stamps it): the hinge's
 * thinnest door. Reads no studio item. Centimetres. */
export const unstockedFrontThickness = (): number => NO_MATERIAL_FRONT_CM;
/** How far a closed door's middle stands in front of the carcass at least: the hinge's standoff. Cm. */
const HINGE_STANDOFF_CM = (HINGE_ENTRY.rules.clearanceMm.standoff ?? 12) / 10;
/** The bumper gap kept between the carcass's front edges and a closed door's back face, so a thick door clears. Cm. */
const BUMPER_CM = (HINGE_ENTRY.rules.clearanceMm.bumper ?? 3) / 10;

/** What the saved format and the domain accept for a front: 4 mm glass to a 5 cm framed or solid-wood door. Cm. */
export const FRONT_THICKNESS_CM = { min: .4, max: 5, step: .1 } as const;

const frontDecor = (studioCtx: StudioContext, d: FrontDesign) => getDecor(studioCtx, resolveMaterials(d).frontDecorId);

/** The front thickness this piece saved, in cm; none on an old whole-piece stock, whose carcass sets its doors. */
export const savedFrontThickness = (studioCtx: StudioContext, d: FrontDesign): number | undefined =>
  hasLegacyWholePieceStock(studioCtx, d) ? undefined : d.frontThickness;

/** The front thickness when the piece saves none: a kitchen unit's front material, else 18 mm; an old whole-piece stock's
 * carcass; another piece's front material unless its doors are glass over a wooden front; else the hinge's thinnest door.
 * Centimetres. */
export function frontThicknessFallback(studioCtx: StudioContext, d: FrontDesign): number {
  if (isKitchen(d)) return d.materials ? frontDecor(studioCtx, d).thicknessMm / 10 : DEFAULT_BOARD_MM / 10;
  if (hasLegacyWholePieceStock(studioCtx, d)) return wardrobePanelThickness(studioCtx, d);
  if (d.materials && (d.doors !== 'glass' || frontDecor(studioCtx, d).category === 'glass_mirror')) return frontDecor(studioCtx, d).thicknessMm / 10;
  return NO_MATERIAL_FRONT_CM;
}

/** The piece's front thickness: saved, else the fallback. Centimetres. */
export const frontThicknessOf = (studioCtx: StudioContext, d: FrontDesign) => savedFrontThickness(studioCtx, d) ?? frontThicknessFallback(studioCtx, d);

/** The door's standoff: how far its middle stands in front of the carcass (behind it when inset). The hinge's
 * clearances, never a setting (D5). Centimetres. */
export const doorStandoff = (t: number, inset: boolean) => inset ? -t / 2 : Math.max(HINGE_STANDOFF_CM, t / 2 + BUMPER_CM);

/** The hinge's reveal between fronts: a kitchen's reveal and the reveal between stacked inner fronts. Mm. */
const HINGE_REVEAL_MM = HINGE_ENTRY.rules.clearanceMm.reveal ?? 3;
/** A wardrobe's or storage piece's reveal round its doors when its fronts save none. Mm. */
const CABINET_REVEAL_MM = 2;
/** How far an inner drawer front's face stands behind the carcass's front edge, when the piece saves none. Mm. */
const INNER_FRONT_GAP_MM = 3;
/** The gap each side of an inner drawer front, when the piece saves none. Mm. */
const INNER_FRONT_SIDE_GAP_MM = 2;

/** What the saved format and the domain accept for the reveal round each front: 2 to 4 mm. Mm. */
export const FRONT_REVEAL_MM = { min: 2, max: 4, step: 1 } as const;

/** The reveals a range offers, smallest first: its minimum to its maximum by its step. Mm. */
export const frontRevealSteps = (range: { readonly min: number; readonly max: number; readonly step?: number } = FRONT_REVEAL_MM): number[] => {
  const step = range.step ?? FRONT_REVEAL_MM.step;
  return Array.from({ length: Math.floor((range.max - range.min) / step + 1e-9) + 1 }, (_, i) => range.min + i * step);
};
/** Whether a reveal is one the range offers. Mm. */
export const isFrontRevealIn = (mm: unknown, range?: { readonly min: number; readonly max: number; readonly step?: number }): mm is number =>
  frontRevealSteps(range).includes(mm as number);

/** The narrowest design the reveal depends on. */
export type RevealDesign = Pick<PanelStockDesign, 'product' | 'unit'> & {
  readonly n?: number | undefined;
  readonly fronts?: { readonly reveal?: number | undefined } | undefined;
};

/** The reveal when the fronts save none: a kitchen unit the hinge entry's (3 mm), any other piece 2 mm. Mm. */
export const frontRevealFallbackMm = (d: Pick<PanelStockDesign, 'product' | 'unit'>): number =>
  isKitchen(d) ? HINGE_REVEAL_MM : CABINET_REVEAL_MM;
/** The reveal the piece's fronts saved, in mm. */
export const savedFrontRevealMm = (d: RevealDesign): number | undefined => d.fronts?.reveal;
/** The piece's reveal round each front: saved, else the fallback. Mm. */
export const frontRevealMmOf = (d: RevealDesign): number => savedFrontRevealMm(d) ?? frontRevealFallbackMm(d);
/** The piece's reveal round each front. Centimetres. */
export const frontRevealOf = (d: RevealDesign): number => frontRevealMmOf(d) / 10;

/** Where a drawer's own front inside the carcass sits: `gap` its face behind the front edge, `reveal` between stacked
 * fronts, `side` each side. */
export interface InnerFrontFit { readonly gap: number; readonly reveal: number; readonly side: number }
/** The piece's inner front fit in whole mm: saved on its construction, else 3 mm, the hinge entry's reveal (3 mm) and
 * 2 mm. */
export function innerFrontFitMm(d: PanelStockDesign): InnerFrontFit {
  const c = constructionOf(d);
  return {
    gap: c.innerFrontGapMm ?? INNER_FRONT_GAP_MM,
    reveal: c.innerFrontRevealMm ?? HINGE_REVEAL_MM,
    side: c.innerFrontSideGapMm ?? INNER_FRONT_SIDE_GAP_MM,
  };
}
/** The piece's inner front fit. Centimetres. */
export function innerFrontFit(d: PanelStockDesign): InnerFrontFit {
  const mm = innerFrontFitMm(d);
  return { gap: mm.gap / 10, reveal: mm.reveal / 10, side: mm.side / 10 };
}

/** The door handle's height from the floor in whole mm: saved on the piece's construction, else HANDLE_HEIGHT_MM. A
 * kitchen unit always takes HANDLE_HEIGHT_MM. */
export const handleHeightMmOf = (d: PanelStockDesign): number =>
  isKitchen(d) ? HANDLE_HEIGHT_MM : constructionOf(d).handleHeightMm ?? HANDLE_HEIGHT_MM;
/** The door handle's height from the floor. Centimetres. */
export const handleHeightOf = (d: PanelStockDesign): number => handleHeightMmOf(d) / 10;

/** The height a hand reaches a kitchen door's handle at, from the floor (cm): a door wholly under it takes its handle at
 * its top edge, one wholly over it at its bottom edge (a wall unit's door, the top door of a tall unit). */
export const HANDLE_REACH_CM = 110;
/** Where every door's handle is aimed (handles.ts handlePlacement), centimetres up from the piece's bottom: on a kitchen
 * unit the edge nearest HANDLE_REACH_CM against the unit's elevation (a 70 cm wall unit hung at 142 cm takes its handle at
 * the bottom), else the piece's handle height (handleHeightOf). The 3D view, Make, the door's facts and sliding leaves
 * read this one rule. */
export const doorHandleHeight = (d: PanelStockDesign & { readonly unit?: string | undefined }): number =>
  isKitchen(d) ? HANDLE_REACH_CM - kitchenUnit(d.unit).elevation : handleHeightOf(d);

/** The part an inner front is cut for: its own board thickness and its own finish, if any. */
export interface InnerFrontItem { readonly thicknessMm?: number | undefined; readonly f?: LegacyFinish | null | undefined }
/** A drawer's own front inside the carcass: its own board thickness, an old whole-piece stock, a piece with no materials or
 * with no stock-backed carcass take the item's board thickness; else the front material's (the item's own finish's,
 * else the piece's). A glass or mirror front material is never an inner front: the item's board thickness again. It
 * does not follow `frontThickness`: it sits behind the doors and is not hung on hinges. Centimetres. */
export function innerFrontThickness(studioCtx: StudioContext, d: PanelStockDesign, item?: InnerFrontItem): number {
  if (item?.thicknessMm !== undefined || !d.materials || !hasStockBackedRole(d, 'carcass') || hasLegacyWholePieceStock(studioCtx, d)) {
    return wardrobeItemThickness(studioCtx, d, item);
  }
  const decor = getDecor(studioCtx, item?.f ? defaultMaterials(item.f).frontDecorId : d.materials.frontDecorId);
  return decor.category === 'glass_mirror' ? wardrobeItemThickness(studioCtx, d, item) : decor.thicknessMm / 10;
}
