import type { CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey, ResolvedCollections } from './collections-section';
import { platformCatalog } from './platform-catalog';

/**
 * Read-only view of a resolved catalog's offered items, built in `src/app` from `activeCatalog()` and passed into
 * presentation pickers and lists so presentation never reads `activeCatalog()` directly.
 */
export interface CatalogPort {
  offered<K extends CollectionKey>(collection: K): readonly CollectionEntry<CollectionItem<K>>[];
  offered(collection: string): readonly CollectionEntry<unknown>[];
  /** Every known item, offered or not, with the business's names: for naming what is no longer offered. */
  known<K extends CollectionKey>(collection: K): readonly CollectionEntry<CollectionItem<K>>[];
  known(collection: string): readonly CollectionEntry<unknown>[];
}

export interface CatalogForPort {
  readonly collections: ResolvedCollections<CollectionKey>;
}

export function catalogPort(catalog: CatalogForPort): CatalogPort {
  const collections = catalog.collections as ResolvedCollections<string>;
  return Object.freeze({
    offered(collection: string) {
      return collections.get(collection).offered;
    },
    known(collection: string) {
      return collections.get(collection).known;
    },
  }) as CatalogPort;
}

let platformPort: CatalogPort | undefined;

export function defaultCatalogPort(): CatalogPort {
  return (platformPort ??= catalogPort(platformCatalog()));
}
