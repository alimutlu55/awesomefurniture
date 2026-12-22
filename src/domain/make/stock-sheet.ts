import { getDecor } from '../materials/decor-catalog';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The stock sheet boards are cut from (decision D9): 2800 × 2070 mm, trimmed 10 mm all round, with a 4 mm saw kerf
 * between parts. Millimetres.
 */
export interface SheetDimensions { readonly length: number; readonly width: number }
export interface StockSheetSize extends SheetDimensions { readonly kerf: number; readonly trim: number }
export const PLATFORM_SHEET: StockSheetSize = { length: 2800, width: 2070, kerf: 4, trim: 10 };

/** What a piece's sheet is read from: its saved construction (stock-parameters.ts writes it). */
export interface StockSheetDesign {
  readonly construction?: {
    readonly stockLengthMm?: number | undefined;
    readonly stockWidthMm?: number | undefined;
    readonly sawKerfMm?: number | undefined;
    readonly stockTrimMm?: number | undefined;
    readonly edgePreMillMm?: number | undefined;
    readonly edgeTapeMm?: number | undefined;
  } | undefined;
}

/** What the edgebander mills off each banded edge before taping on this piece (stock-parameters.ts), millimetres: what
 * the piece saves, else none. */
export const edgePreMillOf = (design: StockSheetDesign): number => design.construction?.edgePreMillMm ?? 0;
/** The tape on the edges of a piece that hands reach (drawings/edge-tape.ts), mm; undefined where each board keeps its material's own. */
export const edgeTapeOf = (design: StockSheetDesign): number | undefined => design.construction?.edgeTapeMm;

/** The sheet a piece's boards are cut from (B16): each of the four the piece saves, else the platform sheet's. A piece
 * saving only a kerf keeps the platform's size. The only reader of the piece's sheet; a leaf (the server Worker reaches
 * it through the boards), so it never reads the active catalog. */
export function stockSheetOf(design: StockSheetDesign): StockSheetSize {
  const saved = design.construction;
  return {
    length: saved?.stockLengthMm ?? PLATFORM_SHEET.length,
    width: saved?.stockWidthMm ?? PLATFORM_SHEET.width,
    kerf: saved?.sawKerfMm ?? PLATFORM_SHEET.kerf,
    trim: saved?.stockTrimMm ?? PLATFORM_SHEET.trim,
  };
}

/** The stock sheet a material is cut from in one job: the size the job gives for that material (a board bought in
 *  another format), else the piece's sheet (`stockSheetOf`, which a business sets). Kerf and trim are always the piece's. */
export function stockSheetForDecor(
  design: StockSheetDesign,
  decorId: string,
  overrides?: Readonly<Record<string, SheetDimensions>>,
): StockSheetSize {
  const base = stockSheetOf(design), custom = overrides?.[decorId];
  return custom ? { ...base, length: custom.length, width: custom.width } : base;
}

/** The grain direction of a material SKU (`'vertical' | 'horizontal' | 'none'`). Unknown decors default to `'vertical'`. */
export const grainDirectionOf = (studioCtx: StudioContext, decorId: string): 'vertical' | 'horizontal' | 'none' => {
  try { return getDecor(studioCtx, decorId).grainDirection; } catch { return 'vertical'; }
};

/** A decor with a grain is cut along it: its parts may not turn on the sheet. An unknown decor is taken to have one. */
export const hasGrain = (studioCtx: StudioContext, decorId: string) => grainDirectionOf(studioCtx, decorId) !== 'none';

/** Whether a part `length` along its grain by `width` fits the piece's trimmed sheet (`stockSheetOf`): as it lies, or
 * turned when the decor has no grain. Millimetres. */
export function fitsStock(studioCtx: StudioContext, length: number, width: number, decorId: string, stock: StockSheetSize): boolean {
  const L = stock.length - 2 * stock.trim, W = stock.width - 2 * stock.trim;
  return length <= L && width <= W || !hasGrain(studioCtx, decorId) && width <= L && length <= W;
}
