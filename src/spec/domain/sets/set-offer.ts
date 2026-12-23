import type { CollectionEntry } from '../../../catalogue/domain/collection-registry';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { FurnitureSet } from './furniture-set';
import { setRefusals, type SetOffers } from './set-requirements';

/** The ready-made sets of furniture a person can add. */
export interface SetOffer {
  /** Offered (`furniture-sets`), and every piece in them offered (its kitchen preset, storage preset or the wardrobe
   * kind), in collection order with the business's names. */
  readonly furnitureSets: readonly CollectionEntry<FurnitureSet>[];
  offersSet(id: string): boolean;
}

/** A set is offered only where everything in it is: nothing in it is built as a fallback (B91). What each piece needs is
 * one list, read by the build too (set-requirements.ts). */
export function setOffer(studioCtx: Pick<StudioContext, 'offered'>, offer: SetOffers): SetOffer {
  const furnitureSets = Object.freeze(studioCtx.offered('furniture-sets').filter(entry => !setRefusals(entry.item, offer).length));
  const ids = new Set(furnitureSets.map(entry => entry.id));
  return { furnitureSets, offersSet: id => ids.has(id) };
}
