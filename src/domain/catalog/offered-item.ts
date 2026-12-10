import type { CatalogPort } from './catalog-port';
import type { CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey } from './collections-section';

/** The rule every command that sets an item id keeps (D3: reading a saved id never uses it). A `CatalogPort` and the
 * codec's `KnownItems` both fit; either names a known item that is not offered by its label. */
export type ItemOffer = Pick<CatalogPort, 'offered'>;

export type OfferedItem<K extends CollectionKey> =
  | { readonly ok: true; readonly entry: CollectionEntry<CollectionItem<K>> }
  | { readonly ok: false; readonly message: string };

/** Offers nothing: for a caller whose commands set no item id (placing a piece fits its shape and nothing else). */
export const NOTHING_OFFERED: ItemOffer = Object.freeze({ offered: () => [] }) as ItemOffer;

/** The known entry's label when `items` can name it (a `CatalogPort`'s `known`, a `KnownItems`' `get`), else the id. */
function labelOf(items: ItemOffer, collection: string, id: string): string {
  const named = items as ItemOffer & {
    readonly known?: (collection: string) => readonly CollectionEntry<unknown>[];
    readonly get?: (collection: string, id: string) => CollectionEntry<unknown> | undefined;
  };
  const entry = typeof named.get === 'function' ? named.get(collection, id)
    : typeof named.known === 'function' ? named.known(collection).find(e => e.id === id) : undefined;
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
