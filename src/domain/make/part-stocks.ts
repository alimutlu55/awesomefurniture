import type { BoardDecorSKU } from '../materials/decor-types';
import type { EditorDesign } from '../wardrobe/editor-design';

/** Each part with its own thickness or stock (a shelf, divider or fitting with `thicknessMm` or `decorId`) takes the stock
 * resolved for its thickness (a part without one: the carcass's). */
export function updatePartDecors<D extends EditorDesign>(design: D, carcass: BoardDecorSKU, partDecorByMm: ReadonlyMap<number, string>): D {
  if (!partDecorByMm.size) return design;
  const remap = <T extends { thicknessMm?: number | undefined; decorId?: string | undefined }>(part: T): T => {
    if (!part.decorId && part.thicknessMm === undefined) return part;
    const targetMm = part.thicknessMm ?? carcass.thicknessMm;
    const nextId = partDecorByMm.get(targetMm);
    return nextId ? { ...part, decorId: nextId } : part;
  };
  return {
    ...design,
    dividers: design.dividers.map(remap),
    secs: design.secs.map(sec => sec.map(remap)),
  };
}
