import { startingChanges, type FurnitureDesign, type FurnitureModule } from '../furniture-module';
import { FURNITURE_TRAITS } from '../../../design/domain/furniture/furniture-traits';
import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../../../design/domain/wardrobe/cabinet-limits';
import { resizeHeightMinimum } from './cabinet-size-limits';
import { MAX_OUTER_HEIGHT } from './shape/wardrobe-shape';
import { createInitialDesign, createPresetDesign } from './default-design';
import { PIECE_PRESET_IDS, piecePreset, WARDROBE_STANDS } from '../piece-presets';
import { narrowSizes } from '../size-limit-values';
import { lowestHeightOf, sizeKindOf } from '../size-kinds';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** A wardrobe's lowest height; a storage piece's is its kind's (a TV unit may go back down to 50 cm, B53). */
function lowestHeight(studioCtx: StudioContext, design: FurnitureDesign): number {
  const storage = design.piecePreset ? sizeKindOf(studioCtx, design) : undefined;
  return storage ? lowestHeightOf(storage, design) : resizeHeightMinimum(design);
}

/** Wardrobes: one carcass divided into bays of rails, drawers and shelves, planned by Auto design. */
export const WARDROBE_MODULE: FurnitureModule = {
  ...FURNITURE_TRAITS.wardrobe,
  // A storage piece as its preset allows (a sideboard may hang on the wall); a wardrobe on its plinth or on the floor.
  stands: (design, studioCtx: StudioContext) => piecePreset(studioCtx, design.piecePreset)?.stands ?? WARDROBE_STANDS,
  sizes: (studioCtx: StudioContext, design) => narrowSizes(studioCtx, design, { w: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH], h: [lowestHeight(studioCtx, design), MAX_OUTER_HEIGHT], d: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH] }),
  newDesign: createInitialDesign,
  // A new wardrobe, then a new piece of each storage preset: each size kind's new piece (B53).
  newDesigns: (studioCtx: StudioContext) => [createInitialDesign(), ...PIECE_PRESET_IDS.flatMap(id => createPresetDesign(studioCtx, id) ?? [])],
  duplicate: design => structuredClone(design),
  // A new wardrobe is empty: its starting size is only its size.
  startAt: (studioCtx: StudioContext, design, size) => {
    const changes = startingChanges(studioCtx, WARDROBE_MODULE, design, size);
    return changes && { ...structuredClone(design), ...changes };
  },
};
