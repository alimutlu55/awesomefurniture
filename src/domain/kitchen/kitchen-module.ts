import { startingChanges, type FurnitureModule } from '../furniture/furniture-module';
import { kitchenUnit, KITCHEN_UNITS } from './kitchen-units';
import { kindStand } from '../furniture/piece-stand';
import { createKitchenDesign, duplicateKitchenDesign, isCoverUnit, reshareKitchenContents } from './kitchen-design';
import { nearestSetWidth, setCabinetWidths, widestKitchenWidth } from './kitchen-fit';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import { narrowSizes } from '../furniture/size-limit-values';
import type { FurnitureCategoryId } from '../furniture/furniture-taxonomy';

import type { StudioContext } from '../catalog/studio-context';
/** The taxonomy leaf a Cabinets card is filed under (B80): its preset's own `category`, else the kitchen module's. */
// `key` keeps the type from being all optional, which TypeScript refuses for a preset with no category of its own.
export const kitchenPresetCategory = (preset: { readonly key: string; readonly category?: FurnitureCategoryId }): FurnitureCategoryId =>
  preset.category ?? KITCHEN_MODULE.category;

/** Kitchen cabinets: modular base, wall and tall units that share a worktop and plinth along a run.
 * What goes in it is the fitting's fit (furniture/fitting-fit.ts), as in any piece. A unit hangs doors over its open spaces from the one door system a wardrobe has (door-layout.ts doorSpaces): what is
 * inside (shelves, a sink) stays when its door comes off. Fittings that show their own front (drawers, appliances,
 * pull-outs, the flap, open shelves: fittings.ts ownsFront) keep it; no door hangs over them. */
export const KITCHEN_MODULE: FurnitureModule = {
  key: 'kitchen', category: 'kitchen', label: 'Cabinets', noun: 'cabinet', mark: 'K', addLabel: 'Add cabinet', autoDesign: false, doorFit: { ends: .5, onEdge: true },
  fittingFronts: 'overlay', shaped: false, sketch: false, sharedPlinth: true, slidingDoors: false, wallStrips: false,
  // A unit stands as its unit does: a wall unit hangs, a base or tall unit stands on the run's plinth.
  stands: (design) => [kindStand(design)],
  sizes: (studioCtx: StudioContext, design) => {
    // A cover unit fills the gap a corner leaves: it keeps its 5 cm and takes the unit's (saved) widest width.
    const sizes = narrowSizes(studioCtx, design, kitchenUnit(design.unit).sizes);
    return isCoverUnit(design) ? { ...sizes, w: [5, sizes.w[1]] } : sizes;
  },
  newDesign: (studioCtx: StudioContext) => createKitchenDesign(studioCtx, KITCHEN_UNITS[0].key),
  newDesigns: (studioCtx: StudioContext) => KITCHEN_UNITS.map(unit => createKitchenDesign(studioCtx, unit.key)),
  duplicate: duplicateKitchenDesign,
  // No wider than its appliance or mechanism is made in, and only a width its set is made for; a new height re-shares its
  // contents over the new inside, and is refused when they do not fit in it.
  startAt: (studioCtx: StudioContext, design, size) => {
    const changes = startingChanges(studioCtx, KITCHEN_MODULE, design, size);
    if (!changes) return null;
    if (changes.w !== undefined) {
      const widths = sectionWidths(studioCtx, design), sets = setCabinetWidths(studioCtx, design, widths);
      if (changes.w > widestKitchenWidth(studioCtx, design, widths) + 1e-9 || (sets && nearestSetWidth(sets, changes.w) !== changes.w)) return null;
    }
    const resized = changes.h === undefined ? structuredClone(design) : reshareKitchenContents(studioCtx, design, changes.h);
    return resized && { ...resized, ...changes };
  },
  reset: (studioCtx: StudioContext, design) => {
    const unit = design.unit ?? 'base', empty = createKitchenDesign(studioCtx, unit, unit);
    // The fixed panels make a cover unit fit its gap and define its usable width range.
    return isCoverUnit(design) ? { ...empty, n: design.n, wt: design.wt, secs: design.secs } : empty;
  },
};
