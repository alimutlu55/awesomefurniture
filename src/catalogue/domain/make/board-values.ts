import { constructionOf } from './saved-construction';
import type { ConfiguredMaterialsState } from '../../../design/domain/wardrobe/material-choices';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { installationKind, isFixture } from '../../../design/domain/kitchen/kitchen-units';
import { resolveMaterials } from '../materials/configured-materials';
import { findDecor } from '../materials/decor-catalog';
import type { EditorDivider } from '../../../design/domain/wardrobe/editor-design';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { DEFAULT_BOARD_MM, validBoardMillimetres, validDrawerWallMillimetres } from '../../../design/domain/make/board-stock';
import { validShelfThickness, type BoardStockRole, type Construction } from '../../../design/domain/make/make-construction';

import type { StudioContext } from '../studio-context';
/**
 * Low-level board thickness readers shared by carcass geometry, hardware limits and board parameters.
 * Kept free of registry, hardware and assignment imports so every consumer stays acyclic.
 */
export interface PanelStockDesign {
  product?: string | undefined;
  unit?: string | undefined;
  construction?: Partial<Construction> | undefined;
  materials?: ConfiguredMaterialsState | undefined;
}

const LEGACY_KITCHEN_SHELF_MM = 16;

/** Whether a fitting kind builds a wooden drawer box in Make (wardrobe drawers and kitchen pull-out drawers, excluding cargo/pantry). */
export function isDrawerBoxFitting(kind: string | undefined): boolean {
  const def = fitting(kind);
  return !!def && (!!def.innerFront || (def.opens === 'pull' && !!def.hardware?.includes('runners') && !def.hardware.includes('cargoMechanism')));
}

/** Whether a piece currently contains any fitting that builds a drawer box in Make. */
export function hasDrawers(design: { n?: number | undefined; secs?: readonly (readonly { k: string }[])[] | undefined }): boolean {
  const bays = design.secs ?? [];
  const limit = design.n ?? bays.length;
  return bays.slice(0, limit).some(bay => bay.some(item => isDrawerBoxFitting(item.k)));
}

/** Whether Make builds any box on runners in a piece: its drawers', and the tray of a shoe pull-out, which has no drawer front
 * but runs as a low drawer does (wardrobe/shoe-tray.ts). */
export const hasRunnerBoxes = (design: Parameters<typeof hasDrawers>[0]): boolean =>
  hasDrawers(design) || (design.secs ?? []).slice(0, design.n ?? design.secs?.length).some(bay => bay.some(({ k }) => hasTrait(k, 'drawerBox') && !!fitting(k)?.hardware?.includes('runners')));

/** Whether a piece has a structural carcass (wardrobes, storage pieces, and kitchen cabinets — not fixtures or slabs). */
export const hasCarcass = (design: Pick<PanelStockDesign, 'product' | 'unit'>): boolean =>
  !isKitchen(design) || (!isFixture(design) && !installationKind(design));
/** A wardrobe or storage piece with a carcass: its inner drawer fronts, door handles and hanging rails. */
export const isCabinetPiece = (design: Pick<PanelStockDesign, 'product' | 'unit'>): boolean => !isKitchen(design) && hasCarcass(design);
/** A kitchen unit with a carcass: not a fixture (sink, hob) or an installation (filler, end panel, strip). */
export const isKitchenCarcass = (design: Pick<PanelStockDesign, 'product' | 'unit'>): boolean => isKitchen(design) && hasCarcass(design);

/** Whether a specific board role explicitly opted into stock-backed selection. */
export const hasStockBackedRole = (design: PanelStockDesign, role: BoardStockRole): boolean =>
  constructionOf(design).stockBacked?.includes(role) ?? false;

/** Whether any board role on the piece explicitly opted into stock-backed selection. */
export const isStockBacked = (design: PanelStockDesign): boolean =>
  (constructionOf(design).stockBacked?.length ?? 0) > 0;

const decorThicknessMm = (studioCtx: StudioContext, id: string | undefined, valid = validBoardMillimetres): number | undefined => {
  const mm = id ? findDecor(studioCtx, id)?.thicknessMm : undefined;
  return valid(mm) ? mm : undefined;
};
const drawerDecorMm = (studioCtx: StudioContext, design: PanelStockDesign) => decorThicknessMm(studioCtx, design.materials?.drawerDecorId, validDrawerWallMillimetres);

/** Saved piece-level carcass stock in whole millimetres, or undefined when unset. */
export const savedCarcassThicknessMm = (design: PanelStockDesign): number | undefined =>
  hasCarcass(design) ? constructionOf(design).panelThicknessMm : undefined;

/** Carcass thickness fallback when no numeric override is saved: the carcass SKU's stock when stock-backed, else 18 mm. */
export const carcassFallbackMm = (studioCtx: StudioContext, design: PanelStockDesign): number =>
  hasCarcass(design) && hasStockBackedRole(design, 'carcass')
    ? (decorThicknessMm(studioCtx, design.materials?.carcassDecorId) ?? DEFAULT_BOARD_MM)
    : DEFAULT_BOARD_MM;

/** Resolved carcass board thickness in whole millimetres. */
export const carcassThicknessMm = (studioCtx: StudioContext, design: PanelStockDesign): number =>
  savedCarcassThicknessMm(design) ?? carcassFallbackMm(studioCtx, design);

/** Saved piece-level shelf thickness in whole millimetres, or undefined when unset. */
export const savedShelfThicknessMm = (design: PanelStockDesign): number | undefined =>
  hasCarcass(design) ? constructionOf(design).shelfThicknessMm : undefined;

/**
 * Shelf thickness fallback when no numeric override is saved: the shelf SKU's stock when shelf stock is
 * stock-backed, 16 mm for a legacy kitchen without saved materials or board stock, else the carcass thickness.
 */
export function shelfFallbackMm(studioCtx: StudioContext, design: PanelStockDesign): number {
  if (!hasCarcass(design)) return DEFAULT_BOARD_MM;
  if (hasStockBackedRole(design, 'shelf')) {
    const skuMm = decorThicknessMm(studioCtx, design.materials?.shelfDecorId);
    if (skuMm !== undefined) return skuMm;
  }
  if (isKitchen(design) && !design.materials && savedCarcassThicknessMm(design) === undefined) {
    return LEGACY_KITCHEN_SHELF_MM;
  }
  return carcassThicknessMm(studioCtx, design);
}

/** Resolved shelf thickness in whole millimetres, honouring a per-part override first. */
export function shelfThicknessMm(studioCtx: StudioContext, design: PanelStockDesign, part?: { thicknessMm?: number | undefined }): number {
  if (!hasCarcass(design)) return DEFAULT_BOARD_MM;
  const selected = part?.thicknessMm;
  if (!isKitchen(design) && selected !== undefined && validShelfThickness(selected)) return selected;
  return savedShelfThicknessMm(design) ?? shelfFallbackMm(studioCtx, design);
}

/** Saved piece-level drawer-box wall thickness in whole millimetres, or undefined when unset. */
export const savedDrawerThicknessMm = (design: PanelStockDesign): number | undefined =>
  hasCarcass(design) ? constructionOf(design).drawerThicknessMm : undefined;

/** Drawer-box thickness fallback when no numeric override is saved: the drawer SKU's stock when stock-backed,
 * the carcass thickness on legacy whole-wardrobe overrides, the drawer or carcass SKU thickness on a
 * stock-backed carcass (so drawer walls match the SKU they are cut from), else 18 mm. */
export function drawerFallbackMm(studioCtx: StudioContext, design: PanelStockDesign): number {
  if (!hasCarcass(design)) return DEFAULT_BOARD_MM;
  if (hasStockBackedRole(design, 'drawer')) {
    return drawerDecorMm(studioCtx, design) ?? DEFAULT_BOARD_MM;
  }
  if (hasLegacyWholePieceStock(studioCtx, design)) return carcassThicknessMm(studioCtx, design);
  if (hasStockBackedRole(design, 'carcass')) {
    return drawerDecorMm(studioCtx, design) ?? carcassThicknessMm(studioCtx, design);
  }
  return DEFAULT_BOARD_MM;
}

/** Resolved drawer-box wall thickness in whole millimetres. */
export const drawerThicknessMm = (studioCtx: StudioContext, design: PanelStockDesign): number =>
  savedDrawerThicknessMm(design) ?? drawerFallbackMm(studioCtx, design);

/** Resolved drawer-box wall thickness and matching material SKU returned together for Make and B09 readers. */
export interface DrawerBoxWallStock {
  readonly thicknessMm: number;
  readonly thicknessCm: number;
  readonly decorId: string;
}

/**
 * Effective thickness (whole mm) of one drawer's box walls for Make and B09 readers.
 * Uses explicit or stock-backed drawer/carcass stock when set; otherwise on a wardrobe follows the drawer's
 * inner-front thickness (preserving per-part overrides and legacy whole-piece stock), and on a kitchen
 * uses the piece's resolved drawer thickness.
 */
export function effectiveDrawerBoxThicknessMm(studioCtx: StudioContext, design: PanelStockDesign, innerFrontThicknessCm?: number): number {
  if (savedDrawerThicknessMm(design) !== undefined
    || hasStockBackedRole(design, 'drawer')
    || hasStockBackedRole(design, 'carcass')) {
    return drawerThicknessMm(studioCtx, design);
  }
  if (!isKitchen(design) && innerFrontThicknessCm !== undefined) {
    return Math.round(innerFrontThicknessCm * 10);
  }
  return drawerThicknessMm(studioCtx, design);
}

/** Resolve one drawer's wall thickness and matching SKU together, or null if a stock-backed piece has no drawer-eligible SKU. */
export function drawerBoxWallStock(studioCtx: StudioContext, design: PanelStockDesign & { finish?: string | undefined }, innerFrontThicknessCm?: number): DrawerBoxWallStock | null {
  const m = resolveMaterials(design as Parameters<typeof resolveMaterials>[0]);
  const decorId = m.drawerDecorId ?? m.carcassDecorId;
  if (isStockBacked(design)) {
    const sku = findDecor(studioCtx, decorId);
    if (!sku || !sku.allowedZones.includes('drawers')) return null;
  }
  const thicknessMm = effectiveDrawerBoxThicknessMm(studioCtx, design, innerFrontThicknessCm);
  return { thicknessMm, thicknessCm: thicknessMm / 10, decorId };
}

/** Effective thickness of one drawer's box walls in centimetres. */
export const drawerBoxWallThickness = (studioCtx: StudioContext, design: PanelStockDesign, innerFrontThicknessCm?: number) =>
  effectiveDrawerBoxThicknessMm(studioCtx, design, innerFrontThicknessCm) / 10;

/**
 * Whether `design` uses the legacy whole-wardrobe numeric stock override: either a saved `panelThicknessMm`
 * without carcass `stockBacked` (preserving older designs, shelf-only edits and public Size-panel edits), or
 * a numeric `panelThicknessMm` that no longer matches its carcass SKU's stock thickness. Stock-backed carcass
 * choices whose SKU matches `panelThicknessMm` keep fronts and backing independent.
 */
export function hasLegacyWholePieceStock(studioCtx: StudioContext, design: PanelStockDesign): boolean {
  if (isKitchen(design)) return false;
  const saved = savedCarcassThicknessMm(design);
  if (saved === undefined) return false;
  if (!hasStockBackedRole(design, 'carcass')) return true;
  const decor = design.materials?.carcassDecorId ? findDecor(studioCtx, design.materials.carcassDecorId) : undefined;
  return !decor || decor.thicknessMm !== saved;
}

/** Carcass board thickness in centimetres. */
export const wardrobePanelThickness = (studioCtx: StudioContext, design: PanelStockDesign) => carcassThicknessMm(studioCtx, design) / 10;

/** A plinth board's thickness when nothing else sets it (a legacy kitchen's). Centimetres. */
const PLINTH_BOARD = 1.6;
/** The thickness of every plinth board on legs (cm): a kitchen run's, and a piece's own clipped to its legs (B28). 16 mm
 * for legacy unconfigured kitchens, else the carcass stock. */
export const plinthBoardThickness = (studioCtx: StudioContext, d: PanelStockDesign) =>
  d.materials || savedCarcassThicknessMm(d) !== undefined ? wardrobePanelThickness(studioCtx, d) : PLINTH_BOARD;

/**
 * Every piece with fronts: a kitchen unit (an installation strip too, not a fixture or an end panel), and a wardrobe or
 * storage piece with a carcass, doors or not (its drawer fronts and flaps are fronts, and a business default must reach it
 * before its doors go on). `legacy` says whether an old whole-piece stock counts: its fronts' thickness follows its carcass,
 * so `frontThickness` leaves it out (`legacy: false`), but its reveal is its own as on any piece, so `frontReveal`
 * includes it (`legacy: true`).
 */
export function hasFronts(studioCtx: StudioContext, design: PanelStockDesign, { legacy }: { readonly legacy: boolean }): boolean {
  if (isKitchen(design)) return !isFixture(design) && installationKind(design) !== 'end-panel';
  return hasCarcass(design) && (legacy || !hasLegacyWholePieceStock(studioCtx, design));
}

/** An item's own board thickness override, else the piece's carcass thickness. Centimetres. */
export const wardrobeItemThickness = (studioCtx: StudioContext, design: PanelStockDesign, part?: { thicknessMm?: number | undefined }) =>
  !isKitchen(design) && part?.thicknessMm !== undefined && validShelfThickness(part.thicknessMm)
    ? part.thicknessMm / 10 : wardrobePanelThickness(studioCtx, design);

/** A fitting or explicit board can override its piece's shelf stock. Centimetres. */
export const wardrobeShelfThickness = (studioCtx: StudioContext, design: PanelStockDesign, part?: { thicknessMm?: number | undefined }) =>
  shelfThicknessMm(studioCtx, design, part) / 10;

/** A divider's thickness: horizontal dividers and overridden dividers follow shelf stock, vertical dividers follow carcass. */
export const wardrobeDividerThickness = (studioCtx: StudioContext, design: PanelStockDesign, part: EditorDivider) =>
  part.orientation === 'horizontal' || part.thicknessMm !== undefined
    ? wardrobeShelfThickness(studioCtx, design, part) : wardrobePanelThickness(studioCtx, design);

const HORIZONTAL_DIVIDER_DATUM_CM = DEFAULT_BOARD_MM / 20; // 0.9 cm: saved EditorDivider.y = underside + 0.9
/** Underside height (cm above interior floor) of a horizontal EditorDivider from its saved ordinate y. */
export const horizontalDividerUnderside = (y: number): number => y - HORIZONTAL_DIVIDER_DATUM_CM;
/** Saved EditorDivider.y ordinate (cm) for a horizontal divider whose underside sits at y0 above interior floor. */
export const horizontalDividerOrdinate = (y0: number): number => y0 + HORIZONTAL_DIVIDER_DATUM_CM;
/** Offset from a horizontal EditorDivider's saved ordinate y to the board's vertical centre line. */
export const horizontalDividerCenterOffset = (thicknessCm: number): number =>
  thicknessCm / 2 - HORIZONTAL_DIVIDER_DATUM_CM;

/** The least board left between two bores, mm. */
export const MIN_WALL = 2;
