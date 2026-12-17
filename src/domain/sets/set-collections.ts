import { defineCollection } from '../catalog/collection-registry';
import { FURNITURE_SETS } from './furniture-sets';
import type { FurnitureSet } from './furniture-set';

/** The furniture sets a business offers in Add furniture's Ready-made row, and that its room templates may place. A
 * set is shown only where every piece of it is offered too (`furnitureOffer`). Renamable: a business names them its way. */
export const FURNITURE_SETS_COLLECTION = defineCollection<FurnitureSet, 'furniture-sets'>({
  key: 'furniture-sets', label: 'Furniture sets',
  items: () => FURNITURE_SETS,
  idOf: set => set.id, labelOf: set => set.name,
  renamable: true,
});
