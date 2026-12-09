import { activeCatalog } from '../../domain/catalog/active-catalog';
import { applyBoardMaterial } from '../../domain/make/board-stock-selection';
import { isStockBacked } from '../../domain/make/board-values';
import { materialZoneFields, resolveMaterials, withBoardFinish, withOwnBoardFinish } from '../../domain/materials/configured-materials';
import type { TargetZone } from '../../domain/materials/decor-types';
import type { EditorState } from '../projects/editor-scene';

const BOARD_ZONES = Object.keys(materialZoneFields) as readonly TargetZone[];

export type BoardDecorCommandResult =
  | { readonly ok: true; readonly state: EditorState }
  | { readonly ok: false; readonly message?: string | undefined };

/**
 * Shared application-layer validation for board finish edits (`appearance-commands.ts` and `cabinet-piece-commands.ts`):
 * refuses retired SKUs on all pieces, routes stock-backed pieces through `applyBoardMaterial`, and preserves
 * legacy finish behavior for non-stock-backed pieces.
 */
export function resolveCabinetBoardDecor(
  design: EditorState,
  group: string,
  id: string,
  options: { readonly own?: boolean } = {},
): BoardDecorCommandResult {
  const zone = BOARD_ZONES.find(z => z === group);
  if (!zone) return { ok: false };
  const materialsCollection = activeCatalog().collections.get('materials');
  if (materialsCollection.isRetired(id)) {
    return { ok: false, message: `Material ${id} is retired` };
  }
  if (!isStockBacked(design)) {
    const next = options.own ? withOwnBoardFinish(design, zone, id) : withBoardFinish(design, zone, id);
    return next ? { ok: true, state: next } : { ok: false };
  }
  const offered = materialsCollection.offered.map(entry => entry.item);
  const base = options.own
    ? { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } }
    : design;
  const result = applyBoardMaterial(base, zone, id, offered);
  if (result.ok === false) return { ok: false, message: result.message };
  return { ok: true, state: result.value };
}
