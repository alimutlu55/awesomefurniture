import { startingChanges, type FurnitureDesign, type FurnitureModule } from '../furniture/furniture-module';
import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from './cabinet-limits';
import { resizeHeightMinimum } from './cabinet-size-limits';
import { MAX_OUTER_HEIGHT } from './shape/wardrobe-shape';
import { createInitialDesign, createPresetDesign } from './default-design';
import { PIECE_PRESET_IDS, piecePreset, WARDROBE_STANDS } from '../furniture/piece-presets';
import { narrowSizes } from '../furniture/size-limit-values';
import { lowestHeightOf, sizeKindOf } from '../furniture/size-kinds';

import type { KnownItems } from '../catalog/known-items';
/** A wardrobe's lowest height; a storage piece's is its kind's (a TV unit may go back down to 50 cm, B53). */
function lowestHeight(design: FurnitureDesign, known: KnownItems): number {
  const storage = design.piecePreset ? sizeKindOf(design, known) : undefined;
  return storage ? lowestHeightOf(storage, design) : resizeHeightMinimum(design);
}

/** Wardrobes: one carcass divided into bays of rails, drawers and shelves, planned by Auto design. */
export const WARDROBE_MODULE: FurnitureModule = {
  key: 'wardrobe', category: 'wardrobe', label: 'Wardrobe', noun: 'wardrobe', mark: 'W', addLabel: 'New wardrobe', autoDesign: true, doorFit: { ends: 1, onEdge: false },
  fittingFronts: 'inner', shaped: true, sketch: true, sharedPlinth: false, slidingDoors: true,
  // A storage piece as its preset allows (a sideboard may hang on the wall); a wardrobe on its plinth or on the floor.
  stands: (design, known: KnownItems) => piecePreset(design.piecePreset, known)?.stands ?? WARDROBE_STANDS,
  sizes: (design, known: KnownItems) => narrowSizes(design, { w: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH], h: [lowestHeight(design, known), MAX_OUTER_HEIGHT], d: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH] }, known),
  newDesign: createInitialDesign,
  // A new wardrobe, then a new piece of each storage preset: each size kind's new piece (B53).
  newDesigns: (known: KnownItems) => [createInitialDesign(), ...PIECE_PRESET_IDS.flatMap(id => createPresetDesign(id, known) ?? [])],
  duplicate: design => structuredClone(design),
  // A new wardrobe is empty: its starting size is only its size.
  startAt: (design, size, known: KnownItems) => {
    const changes = startingChanges(WARDROBE_MODULE, design, size, known);
    return changes && { ...structuredClone(design), ...changes };
  },
};
