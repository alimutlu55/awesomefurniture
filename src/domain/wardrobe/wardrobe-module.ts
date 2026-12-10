import { startingChanges, type FurnitureModule } from '../furniture/furniture-module';
import { fittingProduct, MENU_KINDS } from './fittings';
import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from './cabinet-limits';
import { resizeHeightMinimum } from './cabinet-size-limits';
import { MAX_OUTER_HEIGHT } from './shape/wardrobe-shape';
import { createInitialDesign } from './default-design';
import { allowsPresetFitting, piecePreset } from '../furniture/piece-presets';
import { narrowSizes } from '../furniture/size-limit-values';

/** Wardrobes: one carcass divided into bays of rails, drawers and shelves, planned by Auto design. */
export const WARDROBE_MODULE: FurnitureModule = {
  key: 'wardrobe', category: 'wardrobe', label: 'Wardrobe', noun: 'wardrobe', mark: 'W', addLabel: 'New wardrobe', autoDesign: true, wholeDoors: true, shaped: true, sketch: true,
  sizes: design => narrowSizes(design, { w: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH], h: [resizeHeightMinimum(design), MAX_OUTER_HEIGHT], d: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH] }),
  allows: (kind, design) => fittingProduct(kind) === 'wardrobe' && allowsPresetFitting(piecePreset(design.piecePreset), kind),
  fittingKinds: design => {
    const preset = piecePreset(design.piecePreset);
    return preset ? MENU_KINDS.filter(kind => allowsPresetFitting(preset, kind)) : MENU_KINDS;
  },
  newDesign: createInitialDesign,
  newDesigns: () => [createInitialDesign()],
  duplicate: design => structuredClone(design),
  // A new wardrobe is empty: its starting size is only its size.
  startAt: (design, size) => {
    const changes = startingChanges(WARDROBE_MODULE, design, size);
    return changes && { ...structuredClone(design), ...changes };
  },
};
