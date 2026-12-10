import type { CatalogPort } from './catalog-port';
import type { KnownItems } from './known-items';
import type { ItemId } from './material-items';
import type { CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey } from './collections-section';

/** The rule every command that sets an item id keeps (D3: reading a saved id never uses it). A `CatalogPort` (by its
 * `known`) and the codec's `KnownItems` (by its `get`) both fit, and either names a known item that is not offered by its
 * label. */
export type ItemOffer = Pick<CatalogPort, 'offered'> & (Pick<CatalogPort, 'known'> | Pick<KnownItems, 'get'>);

export type OfferedItem<K extends CollectionKey> =
  | { readonly ok: true; readonly entry: CollectionEntry<CollectionItem<K>> }
  | { readonly ok: false; readonly message: string };

/** Offers nothing: for a caller whose commands set no item id (placing a piece fits its shape and nothing else). */
export const NOTHING_OFFERED: ItemOffer = Object.freeze({ offered: () => [], known: () => [] }) as ItemOffer;

/** The known entry's label, else the id. */
function labelOf(items: ItemOffer, collection: CollectionKey, id: string): string {
  const entry = 'get' in items ? items.get(collection, id) : items.known(collection).find(e => e.id === id);
  return entry?.label ?? id;
}

/**
 * Whether `id` may be set in `collection`: the business offers it (an offered item is never retired). Refused with
 * "<label> is not offered here." otherwise. Clearing a choice never comes here, and neither does reading a saved one.
 */
export function offeredItem<K extends CollectionKey>(items: ItemOffer, collection: K, id: string): OfferedItem<K> {
  const entry = items.offered(collection).find(e => e.id === id);
  if (entry) return { ok: true, entry };
  return { ok: false, message: `${labelOf(items, collection, id)} is not offered here.` };
}

/** The first of `ids` the business does not offer, refused as `offeredItem` refuses it; ok when it offers them all. */
export function offeredItems(items: ItemOffer, ids: readonly ItemId[]): { readonly ok: true } | { readonly ok: false; readonly message: string } {
  for (const [collection, id] of ids) {
    const offer = offeredItem(items, collection, id);
    if (offer.ok === false) return offer;
  }
  return { ok: true };
}
