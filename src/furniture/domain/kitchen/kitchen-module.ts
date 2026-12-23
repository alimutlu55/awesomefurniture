import { startingChanges, type FurnitureModule } from '../furniture-module';
import { FURNITURE_TRAITS } from '../../../design/domain/furniture/furniture-traits';
import { kitchenUnit, KITCHEN_UNITS, isCoverUnit } from '../../../design/domain/kitchen/kitchen-units';
import { kindStand } from '../../../design/domain/furniture/piece-stand';
import { createKitchenDesign, duplicateKitchenDesign, reshareKitchenContents } from './kitchen-design';
import { nearestSetWidth, setCabinetWidths, widestKitchenWidth } from './kitchen-fit';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import { narrowSizes } from '../size-limit-values';
import type { FurnitureCategoryId } from '../../../design/domain/furniture/furniture-taxonomy';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The taxonomy leaf a Cabinets card is filed under (B80): its preset's own `category`, else the kitchen module's. */
// `key` keeps the type from being all optional, which TypeScript refuses for a preset with no category of its own.
export const kitchenPresetCategory = (preset: { readonly key: string; readonly category?: FurnitureCategoryId }): FurnitureCategoryId =>
  preset.category ?? KITCHEN_MODULE.category;

/** Kitchen cabinets: modular base, wall and tall units that share a worktop and plinth along a run.
 * What goes in it is the fitting's fit (furniture/fitting-fit.ts), as in any piece. A unit hangs doors over its open spaces from the one door system a wardrobe has (door-layout.ts doorSpaces): what is
 * inside (shelves, a sink) stays when its door comes off. Fittings that show their own front (drawers, appliances,
 * pull-outs, the flap, open shelves: fittings.ts ownsFront) keep it; no door hangs over them. */
export const KITCHEN_MODULE: FurnitureModule = {
  ...FURNITURE_TRAITS.kitchen,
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
