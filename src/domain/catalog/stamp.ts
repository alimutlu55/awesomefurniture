import { applyDefaults, type StampCatalog, type StampedPiece } from './stamp-defaults';
import type { EditorDesign } from '../wardrobe/editor-design';
import { presetStartingValues, startingElevation, storageStartingSize, storageStartingValues, unitTypeStartingValues, type OwnStartingValues } from './starting-values';
import { isOwnUnitPreset, type CabinetPreset } from '../kitchen/kitchen-unit-types';

import type { KnownItems } from './known-items';
/** Apply this business's explicit defaults once while creating a piece. `catalog`: the business's, from its port
 * (`StudioContext.stamp`); never a default (B78). `own`: values this piece starts with instead of
 * the business default for those parameters (a kitchen preset's own size, catalog/starting-values.ts). They are checked
 * and assigned like the business's own. */
export function stampNewPiece(design: EditorDesign, catalog: StampCatalog, known: KnownItems, own: OwnStartingValues = {}): StampedPiece {
  return applyDefaults(design, catalog, own, known);
}

/** What a new kitchen unit of `preset` starts with under the catalog (B51): the preset's own starting values for the
 * stamp's `own`, so its own size wins over its unit's, and how high it hangs (cm). A business's own unit type's card
 * (B73) starts at the type's own size. */
export function kitchenUnitStart(preset: CabinetPreset, catalog: StampCatalog, known: KnownItems) {
  const own = isOwnUnitPreset(preset) ? unitTypeStartingValues(preset) : presetStartingValues(preset, catalog.parameters, known);
  return { own, elevation: startingElevation(preset.unit, catalog.parameters, known) };
}

/** What a new storage piece of `preset` starts with under the catalog (B53): its starting size for the stamp's `own`, so
 * it starts at its own size (the business's, else the preset's) whatever plinth the stamp gives it. */
export function storagePieceStart(preset: string, catalog: StampCatalog, known: KnownItems): OwnStartingValues {
  return storageStartingValues(preset, catalog.parameters, known);
}

/** The outer size (cm) a new storage piece of `preset` starts at under the catalog: the size `storagePieceStart` stamps
 * (B23: Sketch's storage templates start at it). */
export function storagePieceSize(preset: string, catalog: StampCatalog, known: KnownItems) {
  return storageStartingSize(preset, catalog.parameters, known);
}
