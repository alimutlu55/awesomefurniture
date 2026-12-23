import type { ResolvedCollection } from '../../catalogue/domain/resolved-catalog';
import type { KnownItems } from '../../catalogue/domain/known-items';

/** A collection resolved before the one being resolved, by key, or undefined. */
export type ResolvedLookup = (collection: string) => Pick<ResolvedCollection<unknown>, 'known' | 'offered' | 'get' | 'isKnown'> | undefined;

type Resolving = NonNullable<ReturnType<ResolvedLookup>>;

/** The items a collection's resolve reads (a slot's `platformDefault`, B87), as `KnownItems`: its own (`self`, under
 * `key`) and those resolved before it (`before`). A collection not resolved yet knows nothing. Never the installed
 * catalog. */
export function resolvingItems(business: string, key: string, self: Resolving, before: ResolvedLookup | undefined): KnownItems {
  const of = (collection: string): Resolving | undefined => collection === key ? self : before?.(collection);
  return Object.freeze({
    business,
    has: (collection: string, id: string) => of(collection)?.isKnown(id) ?? false,
    get: (collection: string, id: string) => of(collection)?.get(id),
    all: (collection: string) => of(collection)?.known ?? [],
    offered: (collection: string) => of(collection)?.offered ?? [],
  }) as KnownItems;
}
