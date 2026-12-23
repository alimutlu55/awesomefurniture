import { applyDefaults, type StampedPiece } from './stamp-defaults';
import { boxesForRunner } from '../boards/runner-boxes';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { presetStartingValues, startingElevation, storageStartingSize, storageStartingValues, unitTypeStartingValues, type OwnStartingValues } from './starting-values';
import { isOwnUnitPreset, type CabinetPreset } from '../kitchen/kitchen-unit-types';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Apply this business's explicit defaults once while creating a piece: the context's own (`StudioContext.stamp`); never a
 * default (B78). `own`: values this piece starts with instead of
 * the business default for those parameters (a kitchen preset's own size, catalog/starting-values.ts). They are checked
 * and assigned like the business's own. Its drawer boxes are ones the runner it starts on carries (runner-boxes.ts). */
export function stampNewPiece(studioCtx: StudioContext, design: EditorDesign, own: OwnStartingValues = {}): StampedPiece {
  const stamped = applyDefaults(design, studioCtx.stamp, own, studioCtx), boxed = boxesForRunner(studioCtx, stamped.design);
  return boxed === stamped.design ? stamped : { ...stamped, design: boxed };
}

/** What a new kitchen unit of `preset` starts with under the catalog (B51): the preset's own starting values for the
 * stamp's `own`, so its own size wins over its unit's, and how high it hangs (cm). A business's own unit type's card
 * (B73) starts at the type's own size. */
export function kitchenUnitStart(studioCtx: StudioContext, preset: CabinetPreset) {
  const { parameters } = studioCtx.stamp;
  const own = isOwnUnitPreset(preset) ? unitTypeStartingValues(preset) : presetStartingValues(studioCtx, preset, parameters);
  return { own, elevation: startingElevation(studioCtx, preset.unit, parameters) };
}

/** What a new storage piece of `preset` starts with under the catalog (B53): its starting size for the stamp's `own`, so
 * it starts at its own size (the business's, else the preset's) whatever plinth the stamp gives it. */
export function storagePieceStart(studioCtx: StudioContext, preset: string): OwnStartingValues {
  return storageStartingValues(studioCtx, preset, studioCtx.stamp.parameters);
}

/** The outer size (cm) a new storage piece of `preset` starts at under the catalog: the size `storagePieceStart` stamps
 * (B23: Sketch's storage templates start at it). */
export function storagePieceSize(studioCtx: StudioContext, preset: string) {
  return storageStartingSize(studioCtx, preset, studioCtx.stamp.parameters);
}
