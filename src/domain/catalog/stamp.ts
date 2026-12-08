import type { ParameterAssignRejectReason } from '../construction/parameter-types';
import { PARAMETERS, type ParameterKey } from '../construction/parameters';
import { furnitureModule } from '../furniture/furniture';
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
  for (const { key, slots } of COLLECTIONS) {
    const collection = catalog.collections.get(key);
    for (const slot of slots) {
      if (!slot.assign || !collection.hasBusinessDefault(slot.key, kind)) continue;
      const id = collection.defaultFor(slot.key, kind);
      if (id !== undefined) {
        const assignSlot = slot.assign as (d: EditorDesign, itemId: string, item?: unknown) => EditorDesign;
        design = assignSlot(design, id, collection.get(id)?.item);
      }
    }
  }

  const offeredMaterials = catalog.collections.get('materials').offered.map(entry => entry.item);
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
