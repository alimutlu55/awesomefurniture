import { isKitchen } from '../furniture/furniture-module';
import { installationKind, isFixture } from '../kitchen/kitchen-units';
import type { ConfiguredMaterialsState } from '../materials/configured-materials';
import { findDecor } from '../materials/decor-catalog';
import type { EditorDivider } from '../wardrobe/editor-design';
import { DEFAULT_BOARD_MM, validBoardMillimetres } from './board-stock';
import { constructionOf, validShelfThickness, type Construction } from './make-construction';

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

/** Whether a piece has a structural carcass (wardrobes, storage pieces, and kitchen cabinets — not fixtures or slabs). */
export const hasCarcass = (design: Pick<PanelStockDesign, 'product' | 'unit'>): boolean =>
  !isKitchen(design) || (!isFixture(design) && !installationKind(design));

const decorThicknessMm = (id: string | undefined): number | undefined => {
  const mm = id ? findDecor(id)?.thicknessMm : undefined;
  return validBoardMillimetres(mm) ? mm : undefined;
};

/** Saved piece-level carcass stock in whole millimetres, or undefined when unset. */
export const savedCarcassThicknessMm = (design: PanelStockDesign): number | undefined =>
  hasCarcass(design) ? constructionOf(design).panelThicknessMm : undefined;

/** Carcass thickness fallback when no numeric override is saved: the carcass material's stock, else 18 mm. */
export const carcassFallbackMm = (design: PanelStockDesign): number =>
  hasCarcass(design) ? (decorThicknessMm(design.materials?.carcassDecorId) ?? DEFAULT_BOARD_MM) : DEFAULT_BOARD_MM;

/** Resolved carcass board thickness in whole millimetres. */
export const carcassThicknessMm = (design: PanelStockDesign): number =>
  savedCarcassThicknessMm(design) ?? carcassFallbackMm(design);

/** Saved piece-level shelf thickness in whole millimetres, or undefined when unset. */
export const savedShelfThicknessMm = (design: PanelStockDesign): number | undefined =>
  hasCarcass(design) ? constructionOf(design).shelfThicknessMm : undefined;

/** Shelf thickness fallback when no numeric override is saved: the shelf SKU's stock, else carcass thickness. */
export const shelfFallbackMm = (design: PanelStockDesign): number =>
  hasCarcass(design) ? (decorThicknessMm(design.materials?.shelfDecorId) ?? carcassThicknessMm(design)) : DEFAULT_BOARD_MM;

/** Resolved shelf thickness in whole millimetres, honouring a per-part override first. */
export function shelfThicknessMm(design: PanelStockDesign, part?: { thicknessMm?: number | undefined }): number {
  if (!hasCarcass(design)) return DEFAULT_BOARD_MM;
  const selected = part?.thicknessMm;
  if (!isKitchen(design) && selected !== undefined && validShelfThickness(selected)) return selected;
  return savedShelfThicknessMm(design) ?? shelfFallbackMm(design);
}

/** Saved piece-level drawer-box wall thickness in whole millimetres, or undefined when unset. */
export const savedDrawerThicknessMm = (design: PanelStockDesign): number | undefined =>
  hasCarcass(design) ? constructionOf(design).drawerThicknessMm : undefined;

/** Drawer-box thickness fallback when no numeric override is saved: the drawer SKU's stock, else 18 mm. */
export const drawerFallbackMm = (design: PanelStockDesign): number =>
  hasCarcass(design) ? (decorThicknessMm(design.materials?.drawerDecorId) ?? DEFAULT_BOARD_MM) : DEFAULT_BOARD_MM;

/** Resolved drawer-box wall thickness in whole millimetres. */
export const drawerThicknessMm = (design: PanelStockDesign): number =>
  savedDrawerThicknessMm(design) ?? drawerFallbackMm(design);

/**
 * Whether `design` uses the legacy whole-wardrobe numeric stock override: a saved `panelThicknessMm`
 * that does not match its carcass SKU's own stock thickness (so backs and wooden doors follow it,
 * preserving older designs and public Size-panel edits). Stock-backed carcass choices keep fronts and
 * backing independent.
 */
export function hasLegacyWholePieceStock(design: PanelStockDesign): boolean {
  if (isKitchen(design)) return false;
  const saved = savedCarcassThicknessMm(design);
  if (saved === undefined) return false;
  const decor = design.materials?.carcassDecorId ? findDecor(design.materials.carcassDecorId) : undefined;
  return !decor || decor.thicknessMm !== saved;
}

/** Carcass board thickness in centimetres. */
export const wardrobePanelThickness = (design: PanelStockDesign) => carcassThicknessMm(design) / 10;

/** An item's own board thickness override, else the piece's carcass thickness. Centimetres. */
export const wardrobeItemThickness = (design: PanelStockDesign, part?: { thicknessMm?: number | undefined }) =>
  !isKitchen(design) && part?.thicknessMm !== undefined && validShelfThickness(part.thicknessMm)
    ? part.thicknessMm / 10 : wardrobePanelThickness(design);

/** A fitting or explicit board can override its piece's shelf stock. Centimetres. */
export const wardrobeShelfThickness = (design: PanelStockDesign, part?: { thicknessMm?: number | undefined }) =>
  shelfThicknessMm(design, part) / 10;

/** A divider's thickness: horizontal dividers and overridden dividers follow shelf stock, vertical dividers follow carcass. */
export const wardrobeDividerThickness = (design: PanelStockDesign, part: EditorDivider) =>
  part.orientation === 'horizontal' || part.thicknessMm !== undefined
    ? wardrobeShelfThickness(design, part) : wardrobePanelThickness(design);
