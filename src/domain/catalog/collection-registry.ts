import { checkFormerKeys } from '../construction/former-keys';
import type { FieldDescriptor, FieldProblem } from '../construction/field-descriptors';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { KnownItems } from './known-items';
import type { FurnitureKind } from '../furniture/furniture-module';

/**
 * The collection registry: every library a woodwork business could narrow or extend, declared once. A collection reads
 * today's registry (decors, finishes, handles, units...) and never copies it; a business may then allow some of its
 * items, add items of its own, choose a default per slot and furniture kind, and retire items. This file holds the
 * types and the lookups; the entries live next to the registries they read (`materials/material-collections.ts`,
 * `wardrobe/front-collections.ts`...) and are gathered in `collections.ts`. `resolve-collection.ts` applies a business's
 * choice.
 */

/** Where an item comes from: the platform, a supplier's shared library (B22), or one business's own. */
export type CollectionLayer = 'platform' | 'own' | `supplier:${string}`;
/** The layers a registry's own items can carry (an own item is made by `ownItem.build`). */
export type SourceLayer = 'platform' | `supplier:${string}`;
export type ItemPicture = { readonly colour: string } | { readonly image: string };

/**
 * A place a default applies (the carcass decor, the handle colour...). A business chooses a default per slot and per
 * furniture kind, because the platform's already differ (a new wardrobe is Oak, a new kitchen unit White).
 */
export interface CollectionSlot<T> {
  readonly key: string;
  readonly formerKeys?: readonly string[];
  readonly label: string;
  /** Whether the slot exists for a kind of furniture (a worktop slot only for kitchens). */
  kinds(kind: FurnitureKind): boolean;
  /** Whether an item may fill it (a decor allowed in the zone). Absent: any item. */
  accepts?(item: T): boolean;
  /** The id today's code gives a new piece of that kind, read from the new piece; undefined where the slot follows something else.
   * `known` holds the items being resolved (this collection's and those resolved before it): a resolve never reads the
   * installed catalog (B87). */
  platformDefault(design: EditorDesign, known: KnownItems): string | undefined;
  /** Apply a default using the piece's finish or front rules. Absent until the piece can store the choice. */
  assign?(design: EditorDesign, id: string, item?: T): EditorDesign;
  /** A business may offer no item for this slot: then it needs no default, and what needs the item is not offered (B48). */
  readonly optional?: boolean;
  /** Read by a piece's creator when it makes one (the preset a kitchen starts from, B91), never stamped on a piece: a
   * default without `assign`. */
  readonly readAtCreation?: true;
}

/** Helpers passed to `ownItem.build` when resolving a business's own items. */
export interface OwnItemBuildContext {
  /** Resolves a validated `asset:` reference (e.g. `asset:textures/oak.webp`) to a plain URL under the business's prefix. */
  asset(ref: string): string;
  /**
   * An item of another collection, by its id: only a collection one of this item's choice fields names (`from: {
   * collection }`), which `resolutionOrder` resolves first. Undefined where that collection has no such item, and always
   * in the profile's shape check, which resolves no other collection: a build must still build there (the item is
   * thrown away). Asking for a collection no field names throws.
   */
  item(collection: string, id: string): unknown;
}

/**
 * One item an own entry gives (B84): its id before the business prefix, its field values, and where its problems are
 * reported, relative to the entry (`thicknesses[2]`; absent for the entry itself).
 */
export interface OwnItemPart {
  readonly id: unknown;
  readonly values: Readonly<Record<string, unknown>>;
  readonly path?: string | undefined;
}

export type OwnItemExpansion =
  | { readonly ok: true; readonly parts: readonly OwnItemPart[] }
  | { readonly ok: false; readonly problems: readonly FieldProblem[] };

/** How a business describes an item of its own. Declared by the task that builds each library's own items, not by the registry. */
export interface OwnItemDefinition<T> {
  /** The values a business enters, drawn by the admin and checked by `checkField`. The item's `id` is added to them. */
  readonly fields: readonly FieldDescriptor[];
  /**
   * Optional: one entry gives the values of one or more items (a material entered once with every thickness it stocks
   * gives one stock per thickness). Runs once the entry's fields are checked; each part is then checked, built and
   * checked again like a separate entry, its problems named by its path. Problems it returns are relative to the entry.
   * Absent: one entry, one item, with the entry's id and values.
   */
  expand?(values: Readonly<Record<string, unknown>>): OwnItemExpansion;
  /** The item made from them: the same type as the platform's, so every reader handles it like any other. */
  build(values: Readonly<Record<string, unknown>>, id: string, context: OwnItemBuildContext): T;
  /** Problems the domain's own rules find in the built item (for hardware, the entry's rules). */
  check?(item: T): readonly FieldProblem[];
}

export interface CollectionDefinition<T, Key extends string = string> {
  /** 'materials', 'handle-finishes': kebab-case and permanent once a business saves it. */
  readonly key: Key;
  readonly formerKeys?: readonly string[];
  /** For the admin. */
  readonly label: string;
  /** Reads today's registry: the registry's own objects in its order, never a copy. */
  items(): readonly T[];
  /** The id designs already save where they save one (decor id, finish key, unit key...). */
  idOf(item: T): string;
  /** Today's name or label, word for word. */
  labelOf(item: T): string;
  pictureOf?(item: T): ItemPicture | undefined;
  /** Where the item comes from. Default: the platform. */
  layerOf?(item: T): SourceLayer;
  /** Where a business may choose a default. Absent: no defaults. */
  readonly slots?: readonly CollectionSlot<T>[];
  /** Absent: the business adds no items of its own to this collection yet. */
  readonly ownItem?: OwnItemDefinition<T> | undefined;
  /** Ids of items merged into this one (C4: the cutlery and pan drawers into the drawer), read as its id in a profile
   * written before (`profile-merges.ts`). */
  mergedIdsOf?(item: T): readonly string[];
  /** Whether an item was added after profiles were first written (B91): a profile written before it, which states it
   * nowhere, reads it as the platform offers it (`withLaterItems`), as a parameter added later reads the platform's value. */
  addedLater?(item: T): boolean;
  /** Whether a business may show an item under its own name (`labels`). Default: false. */
  readonly renamable?: boolean;
  /** False for a collection with no offer: its items are only pointed at by id by other items (material families), so
   * nothing reads what it offers and a profile lists none of them in `allow` or `declined` (B91). Default: true. */
  readonly offer?: false;
}

export type Collection<T = unknown, Key extends string = string> = Readonly<Omit<CollectionDefinition<T, Key>, 'slots' | 'layerOf'>>
  & { readonly slots: readonly CollectionSlot<T>[]; layerOf(item: T): SourceLayer };

/** An item as a picker, the admin and a profile see it. `item` is the registry's own object, not a clone. */
export interface CollectionEntry<T> {
  readonly id: string;
  readonly label: string;
  readonly picture?: ItemPicture | undefined;
  readonly layer: CollectionLayer;
  readonly item: T;
  /**
   * Own items only: the field values the business wrote, without `id` and without the asset fields (pictures,
   * textures, swatches), which resolve to URLs on the business's asset host. What `checkRetirement` compares (B71).
   */
  readonly values?: Readonly<Record<string, unknown>> | undefined;
}

const KEY_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function defineCollection<T, const Key extends string>(definition: CollectionDefinition<T, Key>): Collection<T, Key> {
  const { key } = definition;
  if (!KEY_PATTERN.test(key)) throw new Error(`Collection ${key}: its key must be kebab-case`);
  if (definition.label.trim() === '') throw new Error(`Collection ${key}: it needs a label`);
  const slots = definition.slots ?? [], slotKeys = slots.map(slot => slot.key);
  if (new Set(slotKeys).size !== slotKeys.length) throw new Error(`Collection ${key}: two slots share a key`);
  for (const slot of slots) if (!KEY_PATTERN.test(slot.key)) throw new Error(`Collection ${key}: slot ${slot.key} must be kebab-case`);
  checkFormerKeys(`Collection ${key} slots`, slots);
  const ownKeys = definition.ownItem?.fields.map(field => field.key) ?? [];
  if (new Set(ownKeys).size !== ownKeys.length || ownKeys.includes('id')) throw new Error(`Collection ${key}: own item fields must be unique and not 'id'`);
  const layerOf = definition.layerOf ?? (() => 'platform' as const);
  return Object.freeze({ ...definition, slots, layerOf });
}

/** Any collection, whatever its items: the registry's list holds many types. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyCollection = Collection<any, string>;

/** Lookups over a list of collections. `collections.ts` binds the platform's list; a test binds its own. */
export function collectionRegistry<const List extends readonly AnyCollection[]>(list: List) {
  const keys = list.map(c => c.key);
  if (new Set(keys).size !== keys.length) throw new Error('Two collections share a key');
  checkFormerKeys('Collections', list);
  type Key = List[number]['key'];
  const collection = (key: Key): List[number] => {
    const found = list.find(c => c.key === key);
    if (!found) throw new Error('Unknown collection ' + key);
    return found;
  };
  return { COLLECTIONS: list, collection };
}

/** The platform's items as entries, in the registry's order. */
export function platformEntries<T>(collection: Collection<T>): readonly CollectionEntry<T>[] {
  return collection.items().map(item => ({
    id: collection.idOf(item), label: collection.labelOf(item), picture: collection.pictureOf?.(item),
    layer: collection.layerOf(item), item,
  }));
}

/** The collections an own item's choice fields (a list's rows included) choose from: those its build may read (`item`). */
export function chosenCollections(definition: Pick<OwnItemDefinition<unknown>, 'fields'>): ReadonlySet<string> {
  const fields = definition.fields.flatMap(field => field.kind === 'list' ? field.fields : [field]);
  return new Set(fields.flatMap(field => field.kind === 'choice' && 'collection' in field.from ? [field.from.collection] : []));
}

/** A slot that exists for every kind of furniture. */
export const everyKind = () => true;
