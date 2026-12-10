import type { CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey, ResolvedCollections } from './collections-section';
import type { StudioSettings } from './business-profile';
import { parameterLimits, type ParameterLimits } from './parameter-limits-port';
import type { ResolvedParameters } from './parameters-section';
import type { StampCatalog } from './stamp-defaults';
import type { Method } from '../construction/method-registry';
import type { ResolvedMethods } from '../construction/methods-section';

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
  /** What the stamp reads of the catalog (its parameters and collections): a new piece is stamped with it (B78). */
  readonly stamp: StampCatalog;
  /** The methods the business offers in a method family, in registry order (B26). */
  offeredMethods(family: string): readonly Method[];
  /** The method a new piece of `kind` gets in `family` under this business, if the family applies to the kind. */
  defaultMethod(family: string, kind: string): string | undefined;
}

export interface CatalogForPort {
  readonly collections: ResolvedCollections<CollectionKey>;
  readonly parameters: ResolvedParameters;
  readonly studio?: StudioSettings | undefined;
  readonly methods: ResolvedMethods;
}

export function catalogPort(catalog: CatalogForPort): CatalogPort {
  const collections = catalog.collections as ResolvedCollections<string>;
  // The catalog's own sections, typed by string keys here (as catalog-checks.ts gives them to the stamp).
  const stamp = Object.freeze({ parameters: catalog.parameters, collections: catalog.collections, methods: catalog.methods }) as StampCatalog;
  return Object.freeze({
    limits: parameterLimits(catalog),
    stamp,
    offeredMethods: (family: string) => catalog.methods.offered(family),
    defaultMethod: (family: string, kind: string) => catalog.methods.defaultFor(family, kind),
    offered(collection: string) {
      return collections.get(collection).offered;
    },
    known(collection: string) {
      return collections.get(collection).known;
    },
  }) as CatalogPort;
}
