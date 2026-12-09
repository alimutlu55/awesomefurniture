import type { ParameterAssignRejectReason } from '../construction/parameter-types';
import { PARAMETERS, type ParameterKey } from '../construction/parameters';
import { furnitureModule } from '../furniture/furniture';
import { DEFAULT_BOARD_MM } from '../make/board-stock';
import { resolveInheritedDrawerStock } from '../make/board-stock-selection';
import { hasCarcass, hasDrawers } from '../make/board-values';
import { constructionOf, withStockBackedRole } from '../make/make-construction';
import { resolveMaterials } from '../materials/configured-materials';
import type { BoardDecorSKU } from '../materials/decor-types';
import type { EditorDesign } from '../wardrobe/editor-design';
import { activeCatalog } from './active-catalog';
import { COLLECTIONS } from './collections';

interface SkippedDefault {
  readonly key: ParameterKey;
  readonly value: number;
  readonly reason: ParameterAssignRejectReason;
}

/** Apply this business's explicit defaults once while creating a piece. */
export function stampNewPiece(design: EditorDesign, catalog = activeCatalog()): {
  readonly design: EditorDesign;
  readonly skipped: readonly SkippedDefault[];
} {
  const skipped: SkippedDefault[] = [];
  const kind = furnitureModule(design).key;
  const materialsCollection = catalog.collections.get('materials');
  const offeredMaterials = materialsCollection.offered.map(entry => entry.item);

  for (const { key, slots } of COLLECTIONS) {
    const collection = catalog.collections.get(key);
    let beforeCarcassSlot: EditorDesign | undefined;
    let carcassSlotItem: BoardDecorSKU | undefined;
    for (const slot of slots) {
      if (!slot.assign || !collection.hasBusinessDefault(slot.key, kind)) continue;
      const id = collection.defaultFor(slot.key, kind);
      if (id === undefined) continue;
      const item = collection.get(id)?.item;
      if (key === 'materials' && slot.key === 'drawers' && hasCarcass(design) && item) {
        const sku = item as BoardDecorSKU;
        const { min, max } = catalog.parameters.get('drawerThickness').rangeFor(design);
        if (sku.thicknessMm < min || sku.thicknessMm > max) {
          skipped.push({ key: 'drawerThickness', value: sku.thicknessMm, reason: 'outside-range' });
          continue;
        }
        const assignSlot = slot.assign as (d: EditorDesign, itemId: string, item?: unknown) => EditorDesign;
        const updated = assignSlot(design, id, item);
        const now = constructionOf(updated);
        design = {
          ...updated,
          construction: constructionOf({ construction: { ...now, stockBacked: withStockBackedRole(now.stockBacked, 'drawer') } }),
        };
        continue;
      }
      if (key === 'materials' && slot.key === 'carcass') {
        beforeCarcassSlot = design;
        carcassSlotItem = item as BoardDecorSKU | undefined;
      }
      const assignSlot = slot.assign as (d: EditorDesign, itemId: string, item?: unknown) => EditorDesign;
      design = assignSlot(design, id, item);
      if (key === 'materials' && slot.key === 'carcass' && hasCarcass(design) && carcassSlotItem && carcassSlotItem.thicknessMm !== DEFAULT_BOARD_MM) {
        const now = constructionOf(design);
        design = {
          ...design,
          construction: constructionOf({ construction: { ...now, stockBacked: withStockBackedRole(now.stockBacked, 'carcass') } }),
        };
      }
    }
    // After all material slots are applied, ensure any inherited drawer stock is eligible for drawers.
    if (key === 'materials' && beforeCarcassSlot && carcassSlotItem && hasCarcass(design) && hasDrawers(design) && !design.materials?.drawerDecorId) {
      const inherited = resolveInheritedDrawerStock(design, carcassSlotItem, resolveMaterials(design), offeredMaterials);
      if (inherited.ok === false) {
        const restored = beforeCarcassSlot;
        design = {
          ...design,
          materials: design.materials
            ? { ...design.materials, carcassDecorId: resolveMaterials(restored).carcassDecorId }
            : restored.materials,
          ...(restored.construction ? { construction: restored.construction } : {}),
        };
        if (!restored.construction) delete design.construction;
        skipped.push({ key: 'carcassThickness', value: carcassSlotItem.thicknessMm, reason: inherited.reason });
      } else if (inherited.value.drawerDecorId) {
        const now = constructionOf(design);
        design = {
          ...design,
          materials: { ...resolveMaterials(design), drawerDecorId: inherited.value.drawerDecorId },
          ...(inherited.value.addDrawerRole
            ? { construction: constructionOf({ construction: { ...now, stockBacked: withStockBackedRole(now.stockBacked, 'drawer') } }) }
            : {}),
        };
      }
    }
  }

  for (const entry of PARAMETERS) {
    const { key, assign } = entry;
    const setting = catalog.parameters.get(key), value = setting.defaultFor(kind);
    if (value === undefined || !assign || !entry.appliesTo(design)) continue;
    const { min, max } = setting.rangeFor(design);
    if (value < min || value > max) {
      skipped.push({ key, value, reason: 'outside-range' });
      continue;
    }
    let reason: ParameterAssignRejectReason = 'does-not-fit';
    const updated = assign(design, value, {
      materials: offeredMaterials,
      onReject: r => { reason = r; },
    });
    if (updated) design = updated;
    else skipped.push({ key, value, reason });
  }
  return { design, skipped };
}
