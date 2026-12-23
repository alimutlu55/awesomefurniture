import type { CollectionSlot, CollectionEntry } from './collection-registry';
import type { CollectionItem, CollectionKey } from './collection-items';
import type { LimitedParameterRange } from './construction/parameter-types';
import type { ParameterLimit } from './construction/parameter-limit';
import type { Method, MethodRegistry } from './construction/method-registry';
import type { Parameter, ParameterDesign } from './construction/parameter-types';
import type { KnownItems } from './known-items';

/** What a business's catalogue answers once its profile is resolved. The setup module resolves it; the others only ask. */

export interface ResolvedCollection<T> {
  readonly key: string;
  /** What a piece can take from it: each slot's assignment and rule (`collection-registry.ts`). */
  readonly slots: readonly CollectionSlot<T>[];
  /** Every platform item whatever `allow` says (so saved designs keep opening), and the business's own items. */
  readonly known: readonly CollectionEntry<T>[];
  /** The allowed platform items, then the business's own, minus the retired. Registry order, then own order. */
  readonly offered: readonly CollectionEntry<T>[];
  /** Known items retired from `offered`. They stay known so saved designs keep opening. */
  readonly retired: readonly CollectionEntry<T>[];
  /** An item by id, offered or not. */
  get(id: string): CollectionEntry<T> | undefined;
  isKnown(id: string): boolean;
  isOffered(id: string): boolean;
  isRetired(id: string): boolean;
  /** The id a new piece of this kind starts with in a slot, as the profile states it; undefined where the slot has none. */
  defaultFor(slot: string, kind: string): string | undefined;
}

export interface ResolvedCollections<Keys extends string = string> {
  readonly keys: readonly string[];
  /** Every one, in the registry's order: a new piece takes its defaults in it. */
  readonly list: readonly ResolvedCollection<unknown>[];
  get<const Key extends Keys>(key: Key): ResolvedCollection<CollectionItem<Key>>;
}

export interface ResolvedParameter<Key extends string = string> {
  readonly key: Key;
  readonly parameter: Parameter<Key>;
  /** The business's choice within the platform, before a piece is chosen: a range or a list (B69). */
  readonly limit: ParameterLimit;
  /** On this piece: the business's choice within `rangeForParameter` (the entry's rule, the methods, the hardware). */
  limitFor(design: ParameterDesign, known: KnownItems): ParameterLimit;
  /** What this piece can be built with (`rangeForParameter`, with the catalog's method registry). */
  pieceRange(design: ParameterDesign, known: KnownItems): LimitedParameterRange;
  /** The number a new piece of `kind` is stamped with; undefined for `"unsaved"` (the piece follows its own rule) and where
   * the parameter does not apply. */
  defaultFor(kind: string): number | undefined;
  /** The default as the profile states it: a number, `"unsaved"`, or undefined where it states none. */
  stated(kind: string): number | 'unsaved' | undefined;
}

export interface ResolvedParameters<Keys extends string = string> {
  get<const Key extends Keys>(key: Key): ResolvedParameter<Key>;
  /** Every parameter of the registry the catalog was resolved with, in registry order (the order the stamp applies them). */
  readonly list: readonly ResolvedParameter<Keys>[];
}

/** The `methods` section resolved: what a business offers in each family and what a new piece of a kind starts with. */
export interface ResolvedMethods {
  readonly registry: MethodRegistry;
  /** The methods offered in `family`, in registry order. */
  offered(family: string): readonly Method[];
  /** The method a new piece of `kind` gets in `family`: the business's default (B91: never the family's by omission). */
  defaultFor(family: string, kind: string): string | undefined;
}

/** The three sections of a resolved catalog that a new piece is stamped from. */
export interface CatalogSections {
  readonly parameters: ResolvedParameters;
  readonly collections: ResolvedCollections<CollectionKey>;
  readonly methods: ResolvedMethods;
}
