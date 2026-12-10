import type { ParameterAssignRejectReason } from '../construction/parameter-types';
import { allows } from '../construction/parameter-limit';
import type { ParameterKey } from '../construction/parameters';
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
import type { Catalog } from './resolve-catalog';
import { presetStartingValues, startingElevation, storageStartingSize, storageStartingValues, unitTypeStartingValues, type OwnStartingValues } from './starting-values';
import { isOwnUnitPreset, type CabinetPreset } from '../kitchen/kitchen-unit-types';

interface SkippedDefault {
  readonly key: ParameterKey;
  readonly value: number;
  readonly reason: ParameterAssignRejectReason;
}

function restoreDrawerSlot(current: EditorDesign, before: EditorDesign): EditorDesign {
  if (!current.materials) return current;
  const materials = { ...current.materials };
  if (before.materials?.drawerDecorId) materials.drawerDecorId = before.materials.drawerDecorId;
  else delete materials.drawerDecorId;
  return { ...current, materials };
}

interface StampedPiece {
  readonly design: EditorDesign;
  readonly skipped: readonly SkippedDefault[];
}

/** Apply this business's explicit defaults once while creating a piece. `own`: values this piece starts with instead of
 * the business default for those parameters (a kitchen preset's own size, catalog/starting-values.ts). They are checked
 * and assigned like the business's own. */
export function stampNewPiece(design: EditorDesign, catalog = activeCatalog(), own: OwnStartingValues = {}): StampedPiece {
  return applyDefaults(design, catalog, own);
}

/** What a new kitchen unit of `preset` starts with under the catalog (B51): the preset's own starting values for the
 * stamp's `own`, so its own size wins over its unit's, and how high it hangs (cm). A business's own unit type's card
 * (B73) starts at the type's own size. */
export function kitchenUnitStart(preset: CabinetPreset, catalog = activeCatalog()) {
  const own = isOwnUnitPreset(preset) ? unitTypeStartingValues(preset) : presetStartingValues(preset, catalog.parameters);
  return { own, elevation: startingElevation(preset.unit, catalog.parameters) };
}

/** What a new storage piece of `preset` starts with under the catalog (B53): its starting size for the stamp's `own`, so
 * it starts at its own size (the business's, else the preset's) whatever plinth the stamp gives it. */
export function storagePieceStart(preset: string, catalog = activeCatalog()): OwnStartingValues {
  return storageStartingValues(preset, catalog.parameters);
}

/** The outer size (cm) a new storage piece of `preset` starts at under the catalog: the size `storagePieceStart` stamps
 * (B23: Sketch's storage templates start at it). */
export function storagePieceSize(preset: string, catalog = activeCatalog()) {
  return storageStartingSize(preset, catalog.parameters);
}

function applyDefaults(initial: EditorDesign, catalog: Catalog, own: OwnStartingValues, rejectedCarcass?: SkippedDefault): StampedPiece {
  let design = initial;
  const skipped: SkippedDefault[] = rejectedCarcass ? [rejectedCarcass] : [];
  const kind = furnitureModule(initial).key;
  const materialsCollection = catalog.collections.get('materials');
  const offeredMaterials = materialsCollection.offered.map(entry => entry.item);
  const hasCarcassParam = !rejectedCarcass && catalog.parameters.get('carcassThickness').defaultFor(kind) !== undefined;
  const hasDrawerParam = catalog.parameters.get('drawerThickness').defaultFor(kind) !== undefined;

  let carcassSlotItem: BoardDecorSKU | undefined;
  let beforeDrawerSlot: EditorDesign | undefined;
  let drawerSlotItem: BoardDecorSKU | undefined;

  const retryWithOriginalCarcass = (value: number, reason: ParameterAssignRejectReason) => {
    const rejection = skipped.find(entry => entry.key === 'carcassThickness') ?? { key: 'carcassThickness', value, reason };
    // Replay the other defaults once so their stock and fitting geometry use the retained carcass.
    return applyDefaults(initial, catalog, own, rejection);
  };

  const validateCarcassSlot = (): ParameterAssignRejectReason | undefined => {
    if (!carcassSlotItem || !hasCarcass(design)) return;
    if (!allows(catalog.parameters.get('carcassThickness').limitFor(design), carcassSlotItem.thicknessMm)) return 'outside-range';
    if (carcassSlotItem.thicknessMm !== DEFAULT_BOARD_MM) {
      let reason: ParameterAssignRejectReason = 'does-not-fit';
      const updated = CARCASS_THICKNESS.assign!(design, carcassSlotItem.thicknessMm, {
        materials: offeredMaterials,
        onReject: r => { reason = r; },
      });
      if (!updated) return reason;
      design = updated;
      return;
    }
    if (hasDrawers(design) && !design.materials?.drawerDecorId) {
      const inherited = resolveInheritedDrawerStock(design, carcassSlotItem, resolveMaterials(design), offeredMaterials);
      if (inherited.ok === false) return inherited.reason;
      if (inherited.value.drawerDecorId) {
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
    if (!allows(catalog.parameters.get('drawerThickness').limitFor(design), drawerSlotItem.thicknessMm)) {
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
        if (rejectedCarcass) continue;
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
      if (!hasCarcassParam && carcassSlotItem) {
        const reason = validateCarcassSlot();
        if (reason) return retryWithOriginalCarcass(carcassSlotItem.thicknessMm, reason);
      }
    }
  }

  let carcassParamApplied = false;
  let drawerParamApplied = false;
  // The catalog's own registry, in registry order: the platform's PARAMETERS, or a test's registry with its own entries.
  for (const setting of catalog.parameters.list) {
    const { key, parameter: entry } = setting, { assign } = entry;
    if (rejectedCarcass && key === 'carcassThickness') continue;
    const value = Object.hasOwn(own, key) ? own[key] : setting.defaultFor(kind);
    if (value === undefined || !assign || !entry.appliesTo(design)) continue;
    if (!allows(setting.limitFor(design), value)) {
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
  if (hasCarcassParam && !carcassParamApplied && carcassSlotItem) {
    const reason = validateCarcassSlot();
    if (reason) return retryWithOriginalCarcass(carcassSlotItem.thicknessMm, reason);
  }

  // Final drawer-stock check: if a rejected drawer default left drawers inheriting from a carcass-only SKU,
  // resolve an offered drawer-compatible sibling or revert the carcass slot so the stamped piece stays valid.
  if (hasCarcass(design) && hasDrawers(design) && !design.materials?.drawerDecorId) {
    const finalCarcass = offeredMaterials.find(item => item.id === resolveMaterials(design).carcassDecorId);
    if (finalCarcass) {
      const inherited = resolveInheritedDrawerStock(design, finalCarcass, resolveMaterials(design), offeredMaterials);
      if (inherited.ok === false) {
        if (carcassSlotItem || carcassParamApplied) {
          return retryWithOriginalCarcass(finalCarcass.thicknessMm, inherited.reason);
        }
        if (!skipped.some(s => s.key === 'carcassThickness')) {
          skipped.push({ key: 'carcassThickness', value: finalCarcass.thicknessMm, reason: inherited.reason });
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
  }

  return { design, skipped };
}
