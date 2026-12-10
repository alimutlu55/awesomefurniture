import type { CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey, ResolvedCollections } from './collections-section';
import { platformCatalog } from './platform-catalog';

/**
 * The read-only lookup a saved-design codec checks collection IDs against. Built once per resolved catalog in the
 * domain and passed into infrastructure codecs (which may not call `activeCatalog()`).
 */
export interface KnownItems {
  readonly business: string;
  has(collection: CollectionKey, id: string): boolean;
  has(collection: string, id: string): boolean;
  get<K extends CollectionKey>(collection: K, id: string): CollectionEntry<CollectionItem<K>> | undefined;
  get(collection: string, id: string): CollectionEntry<unknown> | undefined;
  all<K extends CollectionKey>(collection: K): readonly CollectionEntry<CollectionItem<K>>[];
  all(collection: string): readonly CollectionEntry<unknown>[];
  /** What the business offers in `collection`: allowed platform items, then its own, minus the retired (registry order,
   * then own order). A subset of `all`, for texts that name what to use. */
  offered<K extends CollectionKey>(collection: K): readonly CollectionEntry<CollectionItem<K>>[];
  offered(collection: string): readonly CollectionEntry<unknown>[];
}

export interface CatalogForKnownItems {
  readonly business: string;
  readonly collections: ResolvedCollections<CollectionKey>;
}

const cache = new WeakMap<object, KnownItems>();

/** Lookup over every resolved collection's `known` items (platform, supplier and own, retired included). */
export function knownItems(catalog: CatalogForKnownItems): KnownItems {
  const existing = cache.get(catalog);
  if (existing) return existing;
  const collections = catalog.collections as ResolvedCollections<string>;
  const lookup: KnownItems = Object.freeze({
    business: catalog.business,
    has(collection: string, id: string): boolean {
      return collections.get(collection).isKnown(id);
    },
    get(collection: string, id: string) {
      return collections.get(collection).get(id);
    },
    all(collection: string) {
      return collections.get(collection).known;
    },
    offered(collection: string) {
      return collections.get(collection).offered;
    },
  }) as KnownItems;
  cache.set(catalog, lookup);
  return lookup;
}

let platformCached: KnownItems | undefined;

/** The public catalog's lookup, memoized. */
export function platformKnownItems(): KnownItems {
  return (platformCached ??= knownItems(platformCatalog()));
}
