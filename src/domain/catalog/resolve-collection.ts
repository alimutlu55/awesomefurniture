import { checkField, type CodeFieldDescriptor, type TextFieldDescriptor, type CollectionLookup, type FieldProblem } from '../construction/field-descriptors';
import { FURNITURE, type FurnitureModule } from '../furniture/furniture';
import type { FurnitureKind } from '../furniture/furniture-module';
import type { EditorDesign } from '../wardrobe/editor-design';
import { platformEntries, type Collection, type CollectionEntry } from './collection-registry';
import { resolveAssetRef } from './resolve-asset';

/**
 * The operations a business has on one collection: **allow** some of the platform's items, **add own** items,
 * choose a **default** per slot and furniture kind, **retire** items and, where the collection is renamable,
 * **rename** items. Pure: it returns the resolved collection or every
 * problem with its path. `resolveCatalog` (B04) calls it once per collection and never repeats these rules.
 * See docs/adding-a-collection.md.
 */

/** What a business chose for one collection, as its profile holds it. */
export interface CollectionChoice {
  /** Ids, globs (`egger-*`) or layers (`layer:platform`, `layer:supplier:egger`). Absent: every platform item. */
  readonly allow?: readonly string[] | undefined;
  /** Values for the collection's own-item fields, each with an `id`. */
  readonly own?: readonly Readonly<Record<string, unknown>>[] | undefined;
  /** `defaults[slot][kind]`: the id the business wants a new piece of that kind to start with. */
  readonly defaults?: Readonly<Record<string, Readonly<Record<string, string>>>> | undefined;
  /** Ids no longer offered. They stay known, so saved designs keep opening. */
  readonly retired?: readonly string[] | undefined;
  /** `labels[id]`: the business's own name for an item. Only for a renamable collection. */
  readonly labels?: Readonly<Record<string, string>> | undefined;
}

export interface ResolveOptions {
  /** The business's name: the namespace of its own items (`b:<business>:<id>`). Nothing compares it. */
  readonly business: string;
  /** Answers whether an id is a known item of another collection, for choice fields. Default: nothing is known. */
  readonly lookup?: CollectionLookup | undefined;
  readonly kinds?: readonly FurnitureModule[];
  /** URL prefix ending in `/` where this business's uploaded files live (e.g. textures, swatches). */
  readonly assets?: string | undefined;
}

export interface ResolvedCollection<T> {
  readonly key: string;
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
  /** The id a new piece of this kind starts with in a slot; undefined where the slot has none. */
  defaultFor(slot: string, kind: string): string | undefined;
  /** Whether the profile chose this default. Inherited defaults already live on the new piece. */
  hasBusinessDefault(slot: string, kind: string): boolean;
}

export type ResolveResult<T> =
  | { readonly ok: true; readonly collection: ResolvedCollection<T> }
  | { readonly ok: false; readonly problems: readonly FieldProblem[] };

/** An own item's id, before it is namespaced. */
export const OWN_ID_FIELD: CodeFieldDescriptor = { kind: 'code', key: 'id', label: 'Id', maxLength: 40 };
/** A business's own name for an item of a renamable collection (`labels`). */
export const LABEL_FIELD: TextFieldDescriptor = { kind: 'text', key: 'label', label: 'Name', maxLength: 40 };
const BUSINESS_FIELD: CodeFieldDescriptor = { kind: 'code', key: 'business', label: 'Business', maxLength: 40 };

export const checkBusinessId = (id: string) => checkField(BUSINESS_FIELD, id, () => false);

export const ownItemId = (business: string, id: string) => `b:${business}:${id}`;

const matcher = (pattern: string): ((id: string) => boolean) => {
  const source = pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  const expression = new RegExp(`^${source}$`);
  return id => expression.test(id);
};

/** Freezes what this module made (the defaults). Never an item: an own item may be built from platform objects that must stay as they are. */
function deepFreeze<V>(value: V): V {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

/** An own item's field values without `id` and without its asset fields: what is built, wherever its files live. */
function ownValues<T>(collection: Collection<T>, record: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const assets = new Set((collection.ownItem?.fields ?? []).filter(f => f.kind === 'asset').map(f => f.key));
  return Object.freeze(Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'id' && !assets.has(key))));
}

function freezeEntry<T>(entry: CollectionEntry<T>): CollectionEntry<T> {
  const picture = entry.picture && Object.freeze({ ...entry.picture });
  return Object.freeze({ ...entry, picture });
}

export interface CheckOwnItemOptions {
  readonly business: string;
  readonly lookup: CollectionLookup;
  readonly path: string;
  /** URL prefix ending in `/`, or `'defer'` when checking profile shape without a catalog source. */
  readonly assets?: string | 'defer' | undefined;
}

export type OwnItemCheckResult<T> =
  | { readonly ok: true; readonly id: string; readonly item: T }
  | { readonly ok: false; readonly problems: readonly FieldProblem[] };

/**
 * Checks one own item's fields, builds it through `ownItem.build` and runs `ownItem.check`. Shared by the profile
 * shape check (`checkCollectionShape`) and `resolveCollection` so own-item validation lives in one place.
 */
export function checkOwnItem<T>(
  collection: Collection<T>,
  values: unknown,
  options: CheckOwnItemOptions,
): OwnItemCheckResult<T> {
  const definition = collection.ownItem;
  const at = options.path;
  if (!definition) return { ok: false, problems: [{ path: at, message: 'this collection takes no items of its own' }] };
  if (values === null || typeof values !== 'object' || Array.isArray(values)) {
    return { ok: false, problems: [{ path: at, message: 'must be an object of values' }] };
  }
  const record = values as Readonly<Record<string, unknown>>;
  const fieldKeys = new Set(definition.fields.map(f => f.key));
  const problems: FieldProblem[] = [];
  problems.push(...checkField(OWN_ID_FIELD, record['id'], options.lookup, `${at}.id`));
  for (const key of Object.keys(record)) if (key !== 'id' && !fieldKeys.has(key)) problems.push({ path: `${at}.${key}`, message: 'is not a field of this item' });
  for (const field of definition.fields) problems.push(...checkField(field, record[field.key], options.lookup, `${at}.${field.key}`));
  if (problems.length > 0) return { ok: false, problems };

  const full = ownItemId(options.business, record['id'] as string);
  const missingAssets: FieldProblem[] = [];
  const context = {
    asset(ref: string): string {
      if (options.assets === 'defer') return ref;
      const field = definition.fields.find(f => f.kind === 'asset' && record[f.key] === ref);
      const resolved = resolveAssetRef(ref, options.assets, field ? `${at}.${field.key}` : at);
      if (resolved.ok === false) {
        missingAssets.push(resolved.problem);
        return '';
      }
      return resolved.url;
    },
  };
  try {
    const item = definition.build(record, full, context);
    if (missingAssets.length > 0) {
      return { ok: false, problems: missingAssets };
    }
    if (collection.idOf(item) !== full) {
      return { ok: false, problems: [{ path: at, message: 'the item was not built with the id it was given' }] };
    }
    const found = definition.check?.(item) ?? [];
    if (found.length > 0) {
      return { ok: false, problems: found.map(p => ({ path: p.path ? `${at}.${p.path}` : at, message: p.message })) };
    }
    return { ok: true, id: full, item };
  } catch (error) {
    return { ok: false, problems: [{ path: at, message: error instanceof Error ? error.message : 'could not be built' }] };
  }
}

export function resolveCollection<T>(collection: Collection<T>, choice: CollectionChoice, options: ResolveOptions): ResolveResult<T> {
  const problems: FieldProblem[] = [];
  const add = (path: string, message: string) => { problems.push({ path, message }); };
  const lookup = options.lookup ?? (() => false);
  problems.push(...checkBusinessId(options.business));

  const platform = platformEntries(collection).map(freezeEntry);

  // Own items: checked field by field, then by the collection's own rules.
  const own: CollectionEntry<T>[] = [];
  const ownRequested = choice.own ?? [];
  if (ownRequested.length > 0 && !collection.ownItem) add('own', 'this collection takes no items of its own');
  else if (collection.ownItem) {
    const seen = new Map<string, number>();
    ownRequested.forEach((values, index) => {
      const at = `own[${index}]`, before = problems.length;
      if (values !== null && typeof values === 'object' && !Array.isArray(values)) {
        const id = values['id'];
        if (typeof id === 'string' && checkField(OWN_ID_FIELD, id, lookup, `${at}.id`).length === 0) {
          const earlier = seen.get(id);
          if (earlier !== undefined) add(`${at}.id`, `is already used by own[${earlier}]`);
          else seen.set(id, index);
        }
      }
      const checked = checkOwnItem(collection, values, { business: options.business, lookup, path: at, assets: options.assets });
      if (checked.ok === false) {
        problems.push(...checked.problems);
        return;
      }
      if (problems.length === before) {
        own.push(freezeEntry({ id: checked.id, label: collection.labelOf(checked.item), picture: collection.pictureOf?.(checked.item),
          layer: 'own', item: Object.freeze(checked.item), values: ownValues(collection, values as Readonly<Record<string, unknown>>) }));
      }
    });
  }

  // Rename: the business's own name for a known item, shown wherever the item is.
  const labels = choice.labels ?? {};
  const renamed = new Map<string, string>();
  if (Object.keys(labels).length > 0 && !collection.renamable) add('labels', 'this collection cannot be renamed');
  else {
    const knownIds = new Set([...platform, ...own].map(entry => entry.id));
    for (const [id, text] of Object.entries(labels)) {
      const at = `labels.${id}`;
      if (!knownIds.has(id)) { add(at, `"${id}" is not an item of this collection`); continue; }
      const found = checkField(LABEL_FIELD, text, lookup, at);
      if (found.length > 0) problems.push(...found);
      else renamed.set(id, text);
    }
  }
  const relabel = (entry: CollectionEntry<T>) => {
    const label = renamed.get(entry.id);
    return label === undefined ? entry : freezeEntry({ ...entry, label });
  };
  const known = [...platform, ...own].map(relabel);
  const byId = new Map(known.map(entry => [entry.id, entry] as const));

  // Allow: ids, globs and layers over the platform's items. An entry that matches nothing is a typo, never an empty list.
  let allowed: readonly CollectionEntry<T>[];
  const knownPlatform = known.slice(0, platform.length);
  if (choice.allow === undefined) allowed = knownPlatform.filter(entry => entry.layer === 'platform');
  else {
    const hits = new Set<CollectionEntry<T>>();
    choice.allow.forEach((entry, index) => {
      const matches = entry.startsWith('layer:') ? (e: CollectionEntry<T>) => e.layer === entry.slice('layer:'.length)
        : (e: CollectionEntry<T>) => matcher(entry)(e.id);
      const matched = knownPlatform.filter(matches);
      if (matched.length === 0) add(`allow[${index}]`, 'matches no item');
      for (const e of matched) hits.add(e);
    });
    allowed = knownPlatform.filter(e => hits.has(e));
  }

  // Retire: known ids only. A retired item stays known and is not offered.
  const retired = new Set<string>();
  (choice.retired ?? []).forEach((id, index) => {
    if (!byId.has(id)) add(`retired[${index}]`, `"${id}" is not an item of this collection`);
    else retired.add(id);
  });
  const offered = [...allowed, ...known.slice(platform.length)].filter(entry => !retired.has(entry.id));
  const offeredIds = new Set(offered.map(entry => entry.id));

  // Defaults per slot and furniture kind: the business's, else the platform's, which must itself be offered.
  const modules = options.kinds ?? FURNITURE;
  const kinds = modules.map(module => module.key);
  const newDesigns = new Map<FurnitureKind, EditorDesign>();
  const newDesign = (kind: FurnitureKind) => {
    if (!newDesigns.has(kind)) newDesigns.set(kind, modules.find(module => module.key === kind)!.newDesign());
    return newDesigns.get(kind)!;
  };
  const chosen = choice.defaults ?? {};
  const businessDefaults: Record<string, Set<string>> = Object.create(null);
  for (const [slotKey, perKind] of Object.entries(chosen)) {
    const slot = collection.slots.find(s => s.key === slotKey);
    if (!slot) { add(`defaults.${slotKey}`, 'no such slot in this collection'); continue; }
    for (const [kind, id] of Object.entries(perKind)) {
      const at = `defaults.${slotKey}.${kind}`;
      if (!(kinds as readonly string[]).includes(kind)) add(at, 'is not a kind of furniture');
      else if (!slot.kinds(kind as FurnitureKind)) add(at, `the ${slotKey} slot does not apply to ${kind}`);
      else if (!slot.assign) add(at, 'cannot be set on a piece yet');
      else if (!byId.has(id)) add(at, `"${id}" is not an item of this collection`);
      else if (retired.has(id)) add(at, `"${id}" is retired`);
      else if (!offeredIds.has(id)) add(at, `"${id}" is not offered`);
      else if (slot.accepts && !slot.accepts(byId.get(id)!.item)) add(at, `the ${slotKey} slot does not accept "${id}"`);
    }
  }
  const defaults: Record<string, Record<string, string>> = Object.create(null);
  for (const slot of collection.slots) {
    for (const kind of kinds) {
      if (!slot.kinds(kind)) continue;
      const business = chosen[slot.key]?.[kind], platformId = business === undefined ? slot.platformDefault(newDesign(kind)) : undefined;
      if (business !== undefined) {
        (defaults[slot.key] ??= Object.create(null))[kind] = business;
        (businessDefaults[slot.key] ??= new Set()).add(kind);
        continue;
      }
      if (platformId === undefined) continue;
      if (!offeredIds.has(platformId)) {
        const noneAccepted = offered.length > 0 && slot.accepts !== undefined && !offered.some(entry => slot.accepts!(entry.item));
        add(
          `defaults.${slot.key}.${kind}`,
          noneAccepted
            ? `${slot.label}: offer an item for this`
            : `the platform default ${platformId} is not offered; choose one`,
        );
      } else (defaults[slot.key] ??= Object.create(null))[kind] = platformId;
    }
  }

  if (problems.length > 0) return { ok: false, problems };
  const retiredEntries = known.filter(entry => retired.has(entry.id));
  const frozenDefaults = deepFreeze(defaults);
  return {
    ok: true,
    collection: Object.freeze({
      key: collection.key,
      known: Object.freeze(known),
      offered: Object.freeze(offered),
      retired: Object.freeze(retiredEntries),
      get: (id: string) => byId.get(id),
      isKnown: (id: string) => byId.has(id),
      isOffered: (id: string) => offeredIds.has(id),
      isRetired: (id: string) => retired.has(id),
      defaultFor: (slot: string, kind: string) => frozenDefaults[slot]?.[kind],
      hasBusinessDefault: (slot: string, kind: string) => businessDefaults[slot]?.has(kind) ?? false,
    }),
  };
}
