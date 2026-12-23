import type { TargetZone } from '../../../design/domain/wardrobe/material-choices';
import type { ParameterAssignRejectReason } from '../../../catalogue/domain/construction/parameter-types';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import { stocksOf } from '../../../catalogue/domain/materials/material-stocks';

export type BoardStockResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: ParameterAssignRejectReason; readonly message: string };

/**
 * Resolve one board stock of the same material family (`manufacturer`, `code`, `surfaceStructure`) as `currentId`
 * in `zone` at exact finished `thicknessMm`, using only the studio's offered material items.
 */
export function resolveBoardStock(
  offered: readonly BoardDecorSKU[],
  currentId: string,
  thicknessMm: number,
  zone: TargetZone,
): BoardStockResult<BoardDecorSKU> {
  const current = offered.find(item => item.id === currentId);
  if (!current) {
    return { ok: false, reason: 'missing-stock', message: `Material ${currentId} is not offered for ${zone}` };
  }
  if (current.allowedZones.includes(zone) && current.thicknessMm === thicknessMm) {
    return { ok: true, value: current };
  }
  const match = stocksOf(offered, currentId, zone).find(item => item.thicknessMm === thicknessMm);
  if (!match) {
    return {
      ok: false, reason: 'missing-stock',
      message: `${current.name} is not offered in ${thicknessMm} mm for ${zone}`,
    };
  }
  return { ok: true, value: match };
}
