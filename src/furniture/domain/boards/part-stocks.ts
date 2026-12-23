import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

/** A shelf, divider or fitting as far as its stock goes: its own thickness and its saved stock, when it has them. */
export interface StockPart { readonly thicknessMm?: number | undefined; readonly decorId?: string | undefined }
/** A part with its own thickness or stock. */
export const ownStock = (part: StockPart) => part.thicknessMm !== undefined || !!part.decorId;
/** A part with its own thickness and no saved stock: set before its role was stock-backed (B72). */
export const unsavedStock = (part: StockPart) => part.thicknessMm !== undefined && !part.decorId;

/** Each part `takes` (by default each with its own thickness or stock) takes the stock resolved for its thickness (a
 * part without one: `carcassMm`). */
export function updatePartDecors<D extends EditorDesign>(
  design: D, carcassMm: number, partDecorByMm: ReadonlyMap<number, string>, takes: (part: StockPart) => boolean = ownStock,
): D {
  if (!partDecorByMm.size) return design;
  const remap = <T extends StockPart>(part: T): T => {
    if (!takes(part)) return part;
    const targetMm = part.thicknessMm ?? carcassMm;
    const nextId = partDecorByMm.get(targetMm);
    return nextId ? { ...part, decorId: nextId } : part;
  };
  return {
    ...design,
    dividers: design.dividers.map(remap),
    secs: design.secs.map(sec => sec.map(remap)),
  };
}
