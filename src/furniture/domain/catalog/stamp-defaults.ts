import { stampMethods } from '../construction/piece-methods';
import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import type { ParameterAssignRejectReason } from '../../../catalogue/domain/construction/parameter-types';
import { allows } from '../../../catalogue/domain/construction/parameter-limit';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { CARCASS_THICKNESS } from '../boards/board-parameters';
import { DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import { resolveInheritedDrawerStock } from '../make/drawer-stock';
import { hasCarcass, hasDrawers } from '../../../catalogue/domain/make/board-values';
import { withStockBackedRole } from '../../../design/domain/make/make-construction';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { CatalogSections } from '../../../catalogue/domain/resolved-catalog';
import type { OwnStartingValues } from './starting-values';

import type { KnownItems } from '../../../catalogue/domain/known-items';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { resolvingContext } from '../../../catalogue/domain/resolving-context';
/**
 * The stamp itself (D3): a business's stated defaults applied once to a new piece, each written only where the piece
 * would not already read it, under a catalog given in hand.
 * `stamp.ts` gives it the installed catalog; the catalog checks give it the sections they hold, so they can check a new
 * piece as it will really be made. It never reads the installed catalog itself.
 */

export interface SkippedDefault {
  readonly key: string;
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

export interface StampedPiece {
  readonly design: EditorDesign;
  readonly skipped: readonly SkippedDefault[];
}

/** What the stamp reads of a catalog: its parameters and collections, and its methods when it has them (B26). */
export type StampCatalog = Pick<CatalogSections, 'parameters' | 'collections'> & Partial<Pick<CatalogSections, 'methods'>>;

export function applyDefaults(initial: EditorDesign, catalog: StampCatalog, own: OwnStartingValues, known: KnownItems, rejectedCarcass?: SkippedDefault): StampedPiece {
  let design = initial;
  const skipped: SkippedDefault[] = rejectedCarcass ? [rejectedCarcass] : [];
  const kind = furnitureTraits(initial).key;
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
    return applyDefaults(initial, catalog, own, known, rejection);
  };

  const validateCarcassSlot = (known: KnownItems): ParameterAssignRejectReason | undefined => {
    if (!carcassSlotItem || !hasCarcass(design)) return;
    if (!allows(catalog.parameters.get('carcassThickness').limitFor(design, known), carcassSlotItem.thicknessMm)) return 'outside-range';
    if (carcassSlotItem.thicknessMm !== DEFAULT_BOARD_MM) {
      let reason: ParameterAssignRejectReason = 'does-not-fit';
      const updated = CARCASS_THICKNESS.assign!(design, carcassSlotItem.thicknessMm, resolvingContext(known), {
        materials: offeredMaterials,
        onReject: r => { reason = r; },
      });
      if (!updated) return reason;
      design = updated;
      return;
    }
    if (hasDrawers(design) && !design.materials?.drawerDecorId) {
      const inherited = resolveInheritedDrawerStock(resolvingContext(known), design, carcassSlotItem, resolveMaterials(design), offeredMaterials);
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
    if (!allows(catalog.parameters.get('drawerThickness').limitFor(design, known), drawerSlotItem.thicknessMm)) {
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

  for (const collection of catalog.collections.list) {
    const { key } = collection;
    for (const slot of collection.slots) {
      if (!slot.assign) continue;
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
      const assignSlot = slot.assign as (d: EditorDesign, itemId: string, studioCtx: StudioContext, item?: unknown) => EditorDesign;
      design = assignSlot(design, id, resolvingContext(known), item);
    }
    // Validate slots that have no numeric parameter default immediately (before other parameters run).
    if (key === 'materials') {
      if (!hasDrawerParam) validateDrawerSlot();
      if (!hasCarcassParam && carcassSlotItem) {
        const reason = validateCarcassSlot(known);
        if (reason) return retryWithOriginalCarcass(carcassSlotItem.thicknessMm, reason);
      }
    }
  }

  // A family's method, where the business set the default for this kind: before the parameters, so a method's own
  // parameters (which apply only with it) are stamped after it.
  if (catalog.methods) design = stampMethods(design, catalog.methods, kind);

  let carcassParamApplied = false;
  let drawerParamApplied = false;
  const chosen: Readonly<Record<string, number | undefined>> = own;
  // The catalog's own registry, in registry order: the platform's PARAMETERS, or a test's registry with its own entries.
  for (const setting of catalog.parameters.list) {
    const { key, parameter: entry } = setting, { assign } = entry;
    if (rejectedCarcass && key === 'carcassThickness') continue;
    const ownValue = Object.hasOwn(chosen, key), value = ownValue ? chosen[key] : setting.defaultFor(kind);
    if (value === undefined || !assign || !entry.appliesTo(design, resolvingContext(known))) continue;
    // D3: a stated default is written only where the piece would not already read it. A number on an entry whose unsaved
    // piece follows a rule of its own (`unsaved`: a material's stock, a grille's switch) is always written, with its role.
    if (!ownValue && !entry.unsaved && value === (entry.saved(design, resolvingContext(known)) ?? entry.fallback(design, resolvingContext(known)))) continue;
    if (!allows(setting.limitFor(design, known), value)) {
      skipped.push({ key, value, reason: 'outside-range' });
      continue;
    }
    let reason: ParameterAssignRejectReason = 'does-not-fit';
    const updated = assign(design, value, resolvingContext(known), {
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
    const reason = validateCarcassSlot(known);
    if (reason) return retryWithOriginalCarcass(carcassSlotItem.thicknessMm, reason);
  }

  // Final drawer-stock check: if a rejected drawer default left drawers inheriting from a carcass-only SKU,
  // resolve an offered drawer-compatible sibling or revert the carcass slot so the stamped piece stays valid.
  if (hasCarcass(design) && hasDrawers(design) && !design.materials?.drawerDecorId) {
    const finalCarcass = offeredMaterials.find(item => item.id === resolveMaterials(design).carcassDecorId);
    if (finalCarcass) {
      const inherited = resolveInheritedDrawerStock(resolvingContext(known), design, finalCarcass, resolveMaterials(design), offeredMaterials);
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
