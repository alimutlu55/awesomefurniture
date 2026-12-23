import { materialZoneFields, resolveMaterials } from '../materials/configured-materials';
import { findDecor } from '../materials/decor-catalog';
import { BOARD_STOCK_ZONES, type BoardStockRole } from '../../../design/domain/make/make-construction';

import type { StudioContext } from '../studio-context';
/** Whether a piece's boards of `role` are cut from board stock: false when the material serving the role's zone
 * (`BOARD_STOCK_ZONES`; a drawer box or back with no material of its own is the carcass's) is glass, which keeps its own
 * thickness (`keepFrontStock`, the frontThickness help). */
export function cutFromBoardStock(studioCtx: StudioContext, design: Parameters<typeof resolveMaterials>[0], role: BoardStockRole): boolean {
  const materials = resolveMaterials(design);
  const id = materials[materialZoneFields[BOARD_STOCK_ZONES[role]]] ?? materials.carcassDecorId;
  return findDecor(studioCtx, id)?.category !== 'glass_mirror';
}
