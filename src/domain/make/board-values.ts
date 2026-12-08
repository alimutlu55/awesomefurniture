import { isKitchen } from '../furniture/furniture-module';
import type { EditorDivider } from '../wardrobe/editor-design';
import { DEFAULT_BOARD_MM } from './board-stock';
import { constructionOf, validShelfThickness, type Construction } from './make-construction';

/**
 * Low-level board thickness readers shared by carcass geometry, hardware limits and board parameters.
 * Kept free of registry, hardware and assignment imports so every consumer stays acyclic.
 */
export interface PanelStockDesign {
  product?: string | undefined;
  construction?: Partial<Construction> | undefined;
}

/** Saved whole-piece carcass stock in whole millimetres, or undefined when unset. */
export const savedCarcassThicknessMm = (design: PanelStockDesign): number | undefined =>
  isKitchen(design) ? undefined : constructionOf(design).panelThicknessMm;

/** Resolved carcass board thickness in whole millimetres. */
export const carcassThicknessMm = (design: PanelStockDesign): number =>
  savedCarcassThicknessMm(design) ?? DEFAULT_BOARD_MM;

/** Saved piece-level shelf thickness in whole millimetres, or undefined when unset. */
export const savedShelfThicknessMm = (design: PanelStockDesign): number | undefined =>
  isKitchen(design) ? undefined : constructionOf(design).shelfThicknessMm;

/** Resolved shelf thickness in whole millimetres, honouring a per-part override first. */
export function shelfThicknessMm(design: PanelStockDesign, part?: { thicknessMm?: number | undefined }): number {
  if (isKitchen(design)) return DEFAULT_BOARD_MM;
  const selected = part?.thicknessMm;
  if (selected !== undefined && validShelfThickness(selected)) return selected;
  return savedShelfThicknessMm(design) ?? carcassThicknessMm(design);
}

/** Carcass board thickness in centimetres. */
export const wardrobePanelThickness = (design: PanelStockDesign) => carcassThicknessMm(design) / 10;

/** An item's own board thickness override, else the piece's carcass thickness. Centimetres. */
export const wardrobeItemThickness = (design: PanelStockDesign, part?: { thicknessMm?: number | undefined }) =>
  !isKitchen(design) && part?.thicknessMm !== undefined && validShelfThickness(part.thicknessMm)
    ? part.thicknessMm / 10 : wardrobePanelThickness(design);

/** A fitting or explicit board can override its wardrobe's stock. Centimetres. */
export const wardrobeShelfThickness = (design: PanelStockDesign, part?: { thicknessMm?: number | undefined }) =>
  shelfThicknessMm(design, part) / 10;

/** A divider's thickness: horizontal dividers and overridden dividers follow shelf stock, vertical dividers follow carcass. */
export const wardrobeDividerThickness = (design: PanelStockDesign, part: EditorDivider) =>
  part.orientation === 'horizontal' || part.thicknessMm !== undefined
    ? wardrobeShelfThickness(design, part) : wardrobePanelThickness(design);
