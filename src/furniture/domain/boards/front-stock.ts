import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import type { ConfiguredMaterialsState } from '../../../design/domain/wardrobe/material-choices';
import { rangeForParameter } from '../construction/parameter-limits';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { FRONT_THICKNESS_CM, frontThicknessOf } from '../wardrobe/front-values';
import type { BoardStockResult } from '../make/stock-match';
import { hasStockBackedRole } from '../../../catalogue/domain/make/board-values';
import { type Construction, withStockBackedRole } from '../../../design/domain/make/make-construction';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A piece's fronts cut from the front material's stock (D4), as B12 did for the back: the 'front' stock-backed role keeps
 * the front thickness and the front material together. Set by the frontThickness parameter with offered materials (a
 * business's stamp) and kept true when a front finish is chosen (applyBoardMaterial).
 */

/** The range a piece's fronts may take: the front's platform range narrowed by the hardware hanging them (its hinges).
 * Read through `parameterRange(design, 'frontThickness')` where the registry is in reach; this is the same rule. Cm. */
export const frontThicknessRange = (studioCtx: StudioContext, design: EditorDesign) =>
  rangeForParameter(studioCtx, { boards: ['front', 'door'], platform: FRONT_THICKNESS_CM, unit: 'cm' }, design);

/** A piece's fronts cut from `sku`: the front material and the front thickness saved together, as one stock-backed
 * choice. The caller has checked the range. */
export function withFrontStock<D extends EditorDesign>(design: D, sku: BoardDecorSKU): D {
  const now = constructionOf(design), materials: ConfiguredMaterialsState = { ...resolveMaterials(design), frontDecorId: sku.id };
  if (materials.linkedDecors && materials.carcassDecorId !== sku.id) materials.linkedDecors = false;
  const construction: Construction = constructionOf({
    construction: { ...now, stockBacked: withStockBackedRole(now.stockBacked, 'front') },
  });
  return { ...design, materials, frontThickness: sku.thicknessMm / 10, construction };
}

/** The piece without the stock-backed front role: its front thickness and front material are independent again. */
export function withoutFrontStock<D extends EditorDesign>(design: D): D {
  if (!hasStockBackedRole(design, 'front')) return design;
  const now = constructionOf(design);
  return { ...design, construction: constructionOf({ construction: { ...now, stockBacked: now.stockBacked?.filter(r => r !== 'front') } }) };
}

/** Choosing a front finish on a piece whose fronts are stock-backed keeps their thickness true: glass drops the role (it
 * keeps its own thickness); a front of another thickness sets the fronts to it when their range allows, else it is
 * refused with the limit. `before` is the piece as it was, `next` with the finish chosen. */
export function keepFrontStock<D extends EditorDesign>(studioCtx: StudioContext, before: D, next: D, chosen: BoardDecorSKU): BoardStockResult<D> {
  if (!hasStockBackedRole(before, 'front')) return { ok: true, value: next };
  if (chosen.category === 'glass_mirror') return { ok: true, value: withoutFrontStock(next) };
  if (chosen.thicknessMm === Math.round(frontThicknessOf(studioCtx, before) * 10)) return { ok: true, value: next };
  const range = frontThicknessRange(studioCtx, before), min = Math.round(range.min * 10), max = Math.round(range.max * 10);
  if (chosen.thicknessMm < min || chosen.thicknessMm > max) {
    const by = chosen.thicknessMm > max ? range.limitedBy?.max : range.limitedBy?.min;
    return {
      ok: false, reason: 'outside-range',
      message: `frontThickness ${chosen.thicknessMm} mm is outside ${min}–${max} mm${by ? ` (${by})` : ''}`,
    };
  }
  return { ok: true, value: withFrontStock(next, chosen) };
}
