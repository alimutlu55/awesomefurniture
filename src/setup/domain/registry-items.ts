import { platformEntries, type CollectionEntry } from '../../catalogue/domain/collection-registry';
import { COLLECTIONS } from './collections';
import type { KnownItems } from '../../catalogue/domain/known-items';
import { withNewDesigns } from '../../furniture/domain/catalog/new-designs';

interface RegistryCollection {
  readonly key: string;
}

/**
 * The registries' own items as `KnownItems`: every item of each collection as its registry lists it, nothing narrowed
 * and no business's own items. What a catalog resolve is passed (`withRegistryItems`, B87): the pieces it stamps and checks are
 * new platform pieces. The first collection with a key wins (a test's own registries before the platform's).
 */
export function registryItems(business: string, collections: readonly RegistryCollection[]): KnownItems {
  const byKey = new Map<string, readonly CollectionEntry<unknown>[]>();
  const byId = new Map<string, Map<string, CollectionEntry<unknown>>>();
  const entries = (key: string) => {
    if (!byKey.has(key)) {
      const collection = collections.find(c => c.key === key);
      const list = collection ? platformEntries(collection as Parameters<typeof platformEntries>[0]) : [];
      byKey.set(key, list);
      byId.set(key, new Map(list.map(entry => [entry.id, entry] as const)));
    }
    return byKey.get(key)!;
  };
  return Object.freeze({
    business,
    has: (collection: string, id: string) => (entries(collection), byId.get(collection)!.has(id)),
    get: (collection: string, id: string) => (entries(collection), byId.get(collection)!.get(id)),
    all: (collection: string) => entries(collection),
    offered: (collection: string) => entries(collection),
  }) as KnownItems;
}

/**
 * Runs a profile check or resolve with the registries' items, passed to `run`, for every lookup it makes: the given
 * registries' collections first, then the platform's, and each kind's new pieces made once (`withNewDesigns`, B91).
 * Never reads an installed catalog (B87).
 */
export function withRegistryItems<T>(business: string, collections: readonly RegistryCollection[], run: (known: KnownItems) => T): T {
  const known = registryItems(business, [...collections, ...COLLECTIONS]);
  return withNewDesigns(() => run(known));
}
