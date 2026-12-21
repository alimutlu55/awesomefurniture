import type { CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey, ResolvedCollections } from './collections-section';
import type { StudioSettings } from './business-profile';
import { parameterLimits, type ParameterLimits } from './parameter-limits-port';
import type { ResolvedParameters } from './parameters-section';
import type { StampCatalog } from './stamp-defaults';
import type { Method } from '../construction/method-registry';
import type { ResolvedMethods } from '../construction/methods-section';
import { knownItems, type KnownItems } from './known-items';
import type { CatalogSource } from './catalog-source';

/**
 * Read-only view of the studio's resolved catalog, built where a runtime starts (the editor's page, a worker, a server
 * request) from that runtime's profile and passed down: nothing reads a catalog from a shared place.
 */
export interface CatalogPort {
  /** Every item of the studio's collections, by id: what each lookup (a decor, a front style, a hinge) is handed. */
  readonly items: KnownItems;
  /** What the catalog was resolved from, to hand to a worker, which resolves its own from it. Absent where the port was
   * built without one (a test): no worker is started then, and the work is done in place. */
  readonly source?: CatalogSource | undefined;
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
  readonly business: string;
  readonly collections: ResolvedCollections<CollectionKey>;
  readonly parameters: ResolvedParameters;
  readonly studio?: StudioSettings | undefined;
  readonly methods: ResolvedMethods;
}

export function catalogPort(catalog: CatalogForPort, source?: CatalogSource): CatalogPort {
  const collections = catalog.collections as ResolvedCollections<string>;
  // The catalog's own sections, typed by string keys here (as catalog-checks.ts gives them to the stamp).
  const stamp = Object.freeze({ parameters: catalog.parameters, collections: catalog.collections, methods: catalog.methods }) as StampCatalog;
  return Object.freeze({
    items: knownItems(catalog),
    ...(source ? { source } : {}),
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
