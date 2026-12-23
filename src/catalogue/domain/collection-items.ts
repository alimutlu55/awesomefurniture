import type { Collection } from './collection-registry';

/**
 * What each collection holds, by the collection's key. The file that defines a collection adds its line here
 * (`declare module`), so a lookup by key knows its item's type and the catalogue names no module above it.
 * `collections.ts` refuses a collection that has no line, or another type than its line says.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface CollectionItems {}

export type CollectionKey = keyof CollectionItems & string;
export type CollectionItem<Key extends string> = Key extends CollectionKey ? CollectionItems[Key] : unknown;
/** The item type of a collection. */
export type ItemOf<C> = C extends Collection<infer Item, string> ? Item : never;
