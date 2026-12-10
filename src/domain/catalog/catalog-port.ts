import type { CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey, ResolvedCollections } from './collections-section';
import type { StudioSettings } from './business-profile';
import { parameterLimits, type ParameterLimits } from './parameter-limits-port';
import type { ResolvedParameters } from './parameters-section';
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
  /** What the business allows each setting to be on a piece, and why a value is refused (B69). */
  readonly limits: ParameterLimits;
}

export interface CatalogForPort {
  readonly collections: ResolvedCollections<CollectionKey>;
  readonly parameters: ResolvedParameters;
  readonly studio?: StudioSettings | undefined;
}

export function catalogPort(catalog: CatalogForPort): CatalogPort {
  const collections = catalog.collections as ResolvedCollections<string>;
  return Object.freeze({
    limits: parameterLimits(catalog),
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
