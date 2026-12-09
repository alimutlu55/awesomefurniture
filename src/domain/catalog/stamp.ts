import type { ParameterAssignRejectReason } from '../construction/parameter-types';
import { PARAMETERS, type ParameterKey } from '../construction/parameters';
import { furnitureModule } from '../furniture/furniture';
import { CARCASS_THICKNESS } from '../make/board-parameters';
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

function restoreCarcassSlot(current: EditorDesign, before: EditorDesign): EditorDesign {
  const next: EditorDesign = {
    ...current,
    materials: current.materials
      ? { ...current.materials, carcassDecorId: resolveMaterials(before).carcassDecorId }
      : before.materials,
  };
  if (before.construction) next.construction = before.construction;
  else delete next.construction;
  return next;
}

function restoreDrawerSlot(current: EditorDesign, before: EditorDesign): EditorDesign {
  if (!current.materials) return current;
  const materials = { ...current.materials };
  if (before.materials?.drawerDecorId) materials.drawerDecorId = before.materials.drawerDecorId;
  else delete materials.drawerDecorId;
  return { ...current, materials };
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
  const hasCarcassParam = catalog.parameters.get('carcassThickness').defaultFor(kind) !== undefined;
  const hasDrawerParam = catalog.parameters.get('drawerThickness').defaultFor(kind) !== undefined;

  let beforeCarcassSlot: EditorDesign | undefined;
  let carcassSlotItem: BoardDecorSKU | undefined;
  let beforeDrawerSlot: EditorDesign | undefined;
  let drawerSlotItem: BoardDecorSKU | undefined;

  const validateCarcassSlot = () => {
    if (!beforeCarcassSlot || !carcassSlotItem || !hasCarcass(design)) return;
    const { min, max } = catalog.parameters.get('carcassThickness').rangeFor(design);
    if (carcassSlotItem.thicknessMm < min || carcassSlotItem.thicknessMm > max) {
      design = restoreCarcassSlot(design, beforeCarcassSlot);
      if (!skipped.some(s => s.key === 'carcassThickness')) {
        skipped.push({ key: 'carcassThickness', value: carcassSlotItem.thicknessMm, reason: 'outside-range' });
      }
      return;
    }
    if (carcassSlotItem.thicknessMm !== DEFAULT_BOARD_MM) {
      let reason: ParameterAssignRejectReason = 'does-not-fit';
      const updated = CARCASS_THICKNESS.assign!(design, carcassSlotItem.thicknessMm, {
        materials: offeredMaterials,
        onReject: r => { reason = r; },
      });
      if (updated) {
        design = updated;
      } else {
        design = restoreCarcassSlot(design, beforeCarcassSlot);
        if (!skipped.some(s => s.key === 'carcassThickness')) {
          skipped.push({ key: 'carcassThickness', value: carcassSlotItem.thicknessMm, reason });
        }
      }
      return;
    }
    if (hasDrawers(design) && !design.materials?.drawerDecorId) {
      const inherited = resolveInheritedDrawerStock(design, carcassSlotItem, resolveMaterials(design), offeredMaterials);
      if (inherited.ok === false) {
        design = restoreCarcassSlot(design, beforeCarcassSlot);
        if (!skipped.some(s => s.key === 'carcassThickness')) {
          skipped.push({ key: 'carcassThickness', value: carcassSlotItem.thicknessMm, reason: inherited.reason });
        }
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
  };

  const validateDrawerSlot = () => {
    if (!beforeDrawerSlot || !drawerSlotItem || !hasCarcass(design)) return;
    const { min, max } = catalog.parameters.get('drawerThickness').rangeFor(design);
    if (drawerSlotItem.thicknessMm < min || drawerSlotItem.thicknessMm > max) {
      design = restoreDrawerSlot(design, beforeDrawerSlot);
      if (!skipped.some(s => s.key === 'drawerThickness')) {
        skipped.push({ key: 'drawerThickness', value: drawerSlotItem.thicknessMm, reason: 'outside-range' });
      }
      return;
    }
    const now = constructionOf(design);
    design = {
      ...design,
      construction: constructionOf({ construction: { ...now, stockBacked: withStockBackedRole(now.stockBacked, 'drawer') } }),
    };
  };

  for (const { key, slots } of COLLECTIONS) {
    const collection = catalog.collections.get(key);
    for (const slot of slots) {
      if (!slot.assign || !collection.hasBusinessDefault(slot.key, kind)) continue;
      const id = collection.defaultFor(slot.key, kind);
      if (id === undefined) continue;
      const item = collection.get(id)?.item;
      if (key === 'materials' && slot.key === 'carcass') {
        beforeCarcassSlot = design;
        carcassSlotItem = item as BoardDecorSKU | undefined;
      } else if (key === 'materials' && slot.key === 'drawers') {
        beforeDrawerSlot = design;
        drawerSlotItem = item as BoardDecorSKU | undefined;
      }
      const assignSlot = slot.assign as (d: EditorDesign, itemId: string, item?: unknown) => EditorDesign;
      design = assignSlot(design, id, item);
    }
    // Validate slots that have no numeric parameter default immediately (before other parameters run).
    if (key === 'materials') {
      if (!hasDrawerParam) validateDrawerSlot();
      if (!hasCarcassParam) validateCarcassSlot();
    }
  }

  let carcassParamApplied = false;
  let drawerParamApplied = false;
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
    if (updated) {
      design = updated;
      if (key === 'carcassThickness') carcassParamApplied = true;
      if (key === 'drawerThickness') drawerParamApplied = true;
    } else {
      skipped.push({ key, value, reason });
    }
  }

  // If a numeric parameter default failed or was skipped, still validate the provisional material slot.
  if (hasDrawerParam && !drawerParamApplied) validateDrawerSlot();
  if (hasCarcassParam && !carcassParamApplied) validateCarcassSlot();

  return { design, skipped };
}
