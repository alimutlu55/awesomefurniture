import type { FurnitureModule } from '../furniture/furniture-module';
import { fitting, KITCHEN_MENU_KINDS } from '../wardrobe/fittings';
import { kitchenUnit, KITCHEN_UNITS } from './kitchen-units';
import { createKitchenDesign, duplicateKitchenDesign, isCoverUnit } from './kitchen-design';
import { narrowSizes } from '../furniture/size-limit-values';

/** Kitchen cabinets: modular base, wall and tall units that share a worktop and plinth along a run.
 * Their fronts are the fittings themselves (drawers, doors, appliances), so there are no whole-front doors. */
export const KITCHEN_MODULE: FurnitureModule = {
  key: 'kitchen', category: 'kitchen', label: 'Cabinets', noun: 'cabinet', mark: 'K', addLabel: 'Add cabinet', autoDesign: false, wholeDoors: false, shaped: false, sketch: false,
  sizes: design => {
    // A cover unit fills the gap a corner leaves: it keeps its 5 cm and takes the unit's (saved) widest width.
    const sizes = narrowSizes(design, kitchenUnit(design.unit).sizes);
    return isCoverUnit(design) ? { ...sizes, w: [5, sizes.w[1]] } : sizes;
  },
  allows: (kind, design) => (fitting(kind)?.kitchen?.units as readonly string[] | undefined)?.includes(kitchenUnit(design.unit).key) ?? false,
  fittingKinds: design => KITCHEN_MENU_KINDS.filter(k => KITCHEN_MODULE.allows(k, design)),
  newDesign: () => createKitchenDesign(KITCHEN_UNITS[0].key),
  newDesigns: () => KITCHEN_UNITS.map(unit => createKitchenDesign(unit.key)),
  duplicate: duplicateKitchenDesign,
  reset: design => {
    const unit = design.unit ?? 'base', empty = createKitchenDesign(unit, unit);
    // The fixed panels make a cover unit fit its gap and define its usable width range.
    return isCoverUnit(design) ? { ...empty, n: design.n, wt: design.wt, secs: design.secs } : empty;
  },
};
