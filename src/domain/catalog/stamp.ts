import { PARAMETERS, parameterRange, type ParameterKey } from '../construction/parameters';
import { furnitureModule } from '../furniture/furniture';
import { installationKind } from '../kitchen/kitchen-units';
import type { EditorDesign } from '../wardrobe/editor-design';
import { activeCatalog } from './active-catalog';
import { COLLECTIONS } from './collections';
import { PUBLIC_BUSINESS } from './platform-catalog';

interface SkippedDefault {
  readonly key: ParameterKey;
  readonly value: number;
  readonly reason: 'outside-range' | 'does-not-fit';
}

/** Apply this business's explicit defaults once while creating a piece. */
export function stampNewPiece(design: EditorDesign, catalog = activeCatalog()): {
  readonly design: EditorDesign;
  readonly skipped: readonly SkippedDefault[];
} {
  const skipped: SkippedDefault[] = [];
  if (catalog.business === PUBLIC_BUSINESS) return { design, skipped };
  const kind = furnitureModule(design).key;
  for (const { key, slots } of COLLECTIONS) {
    const collection = catalog.collections.get(key);
    for (const slot of slots) {
      if (!slot.assign || !collection.hasBusinessDefault(slot.key, kind)) continue;
      const id = collection.defaultFor(slot.key, kind);
      if (id !== undefined) design = slot.assign(design, id);
    }
  }

  // Standalone installation parts take finish defaults without explicit construction overrides.
  if (installationKind(design)) return { design, skipped };

  for (const entry of PARAMETERS) {
    const { key, assign } = entry;
    const value = catalog.parameters.get(key).defaultFor(kind);
    if (value === undefined || !assign || !entry.appliesTo(design)) continue;
    const { min, max } = parameterRange(design, key);
    if (value < min || value > max) {
      skipped.push({ key, value, reason: 'outside-range' });
      continue;
    }
    const updated = assign(design, value);
    if (updated) design = updated;
    else skipped.push({ key, value, reason: 'does-not-fit' });
  }
  return { design, skipped };
}
