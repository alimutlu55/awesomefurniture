import type { CollectionLookup, FieldProblem } from '../construction/field-descriptors';
import { checkCollectionShape } from './business-profile';
import { platformEntries, type AnyCollection, type Collection, type CollectionEntry } from './collection-registry';
import type { COLLECTIONS } from './collections';
import { renameKeys, type ProfileRenames } from './profile-renames';
import { mergeCollectionIds } from './profile-merges';
import type { ProfileSectionContext, SectionResult } from './profile-sections';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from './profile-shape';
import { patternProblem, repeatedIds } from './offer-lists';
import { OWN_ID_FIELD, ownItemId, requestedOwnIds, resolveCollection, type CollectionChoice, type ResolvedCollection } from './resolve-collection';

export type CollectionChoices = Readonly<Record<string, CollectionChoice>>;

type PlatformCollection = typeof COLLECTIONS[number];
export type CollectionKey = PlatformCollection['key'];
export type CollectionItem<Key extends string> = Key extends PlatformCollection['key']
  ? Extract<PlatformCollection, { key: Key }> extends Collection<infer Item, Key> ? Item : never : unknown;

export interface ResolvedCollections<Keys extends string = string> {
  readonly keys: readonly string[];
  get<const Key extends Keys>(key: Key): ResolvedCollection<CollectionItem<Key>>;
}

function checkCollectionTypes(collection: AnyCollection, choice: CollectionChoice): FieldProblem[] {
  const problems = unexpectedKeys(choice, ['allow', 'declined', 'own', 'defaults', 'retired', ...(collection.renamable ? ['labels'] : [])]);
  for (const key of ['allow', 'declined', 'retired', 'own'] as const) {
    if (choice[key] !== undefined && !Array.isArray(choice[key])) problems.push({ path: key, message: 'must be an array' });
  }
  for (const key of ['allow', 'declined', 'retired'] as const) {
    if (Array.isArray(choice[key])) {
      choice[key].forEach((value, index) => {
        if (typeof value !== 'string' || value.trim() === '') {
          problems.push({ path: `${key}[${index}]`, message: 'must be a non-empty string' });
        } else if (key !== 'retired' && patternProblem(value)) problems.push({ path: `${key}[${index}]`, message: patternProblem(value)! });
      });
    }
  }
  // Each id once across allow and declined, as the resolver says it (offer-lists.ts).
  problems.push(...repeatedIds(choice));
  const fields = [OWN_ID_FIELD, ...(collection.ownItem?.fields ?? [])];
  if (Array.isArray(choice.own)) choice.own.forEach((item, index) => {
    const path = `own[${index}]`;
    if (!isProfileRecord(item)) problems.push(objectProblem(path));
    else {
      problems.push(...prefixProblems(path, unexpectedKeys(item, fields.map(field => field.key))));
      for (const field of fields) {
        if (item[field.key] === null && field.kind !== 'number' && field.optional) {
          problems.push({ path: `${path}.${field.key}`, message: field.kind === 'list' ? 'must be a list of rows' : 'must be text' });
        }
      }
    }
  });
  if (choice.labels !== undefined && !isProfileRecord(choice.labels)) problems.push(objectProblem('labels'));
  else for (const [id, text] of Object.entries(choice.labels ?? {})) {
    if (typeof text !== 'string') problems.push({ path: `labels.${id}`, message: 'must be text' });
  }
  if (choice.defaults !== undefined && !isProfileRecord(choice.defaults)) problems.push(objectProblem('defaults'));
  else for (const [slot, perKind] of Object.entries(choice.defaults ?? {})) {
    const path = `defaults.${slot}`;
    if (!isProfileRecord(perKind)) problems.push(objectProblem(path));
    else for (const [kind, id] of Object.entries(perKind)) {
      if (typeof id !== 'string') problems.push({ path: `${path}.${kind}`, message: 'must be text' });
    }
  }
  return problems;
}

export function checkCollections(choices: CollectionChoices, { registries, resolving }: ProfileSectionContext) {
  if (!isProfileRecord(choices)) return [objectProblem()];
  return Object.entries(choices).flatMap(([key, choice]) => {
    const collection = registries.collections.find(collection => collection.key === key);
    if (!collection) return [{ path: key, message: 'unknown key' }];
    if (!isProfileRecord(choice)) return [objectProblem(key)];
    const problems = checkCollectionTypes(collection, choice);
    if (problems.length || resolving) return prefixProblems(key, problems);
    return prefixProblems(key, checkCollectionShape(collection, choice, registries.kinds));
  });
}

export function renameCollections(raw: unknown, { registries }: ProfileSectionContext): ProfileRenames {
  const renamed = renameKeys(raw, registries.collections);
  if (!isProfileRecord(renamed.value)) return renamed;
  let values = renamed.value;
  const problems = [...renamed.problems];

  for (const collection of registries.collections) {
    if (!collection.mergedIdsOf || !Object.hasOwn(values, collection.key)) continue;
    const renamedIds = new Map(collection.items().flatMap(item => collection.mergedIdsOf!(item).map(id => [id, collection.idOf(item)] as const)));
    const merged = mergeCollectionIds(collection.key, values[collection.key], renamedIds);
    problems.push(...merged.problems);
    if (merged.value !== values[collection.key]) values = { ...values, [collection.key]: merged.value };
  }
  values = withLaterItems(values, registries.collections);
  for (const { key, slots } of registries.collections) {
    const choice = Object.hasOwn(values, key) ? values[key] : undefined;
    if (!isProfileRecord(choice) || !Object.hasOwn(choice, 'defaults')) continue;
    const defaults = choice['defaults'];
    const renamedSlots = renameKeys(defaults, slots);
    problems.push(...prefixProblems(`${key}.defaults`, renamedSlots.problems));
    if (renamedSlots.value !== defaults) values = { ...values, [key]: { ...choice, defaults: renamedSlots.value } };
  }
  return { value: values, problems };
}

/** A profile written before an item was added (`addedLater`) and stating it nowhere offers it, as the platform does: in its
 * `allow`, after the items it follows in the registry. */
function withLaterItems(values: Record<string, unknown>, collections: readonly AnyCollection[]): Record<string, unknown> {
  let out = values;
  for (const collection of collections) {
    const choice = out[collection.key];
    if (!collection.addedLater || !isProfileRecord(choice) || !Array.isArray(choice['allow'])) continue;
    const stated = new Set(['allow', 'declined', 'retired'].flatMap(list => Array.isArray(choice[list]) ? choice[list] as unknown[] : []));
    const ids = collection.items().map(item => collection.idOf(item)), allow = [...choice['allow'] as unknown[]];
    for (const item of collection.items().filter(item => collection.addedLater!(item) && !stated.has(collection.idOf(item)))) {
      const id = collection.idOf(item), before = ids.slice(0, ids.indexOf(id)).reverse().find(other => allow.includes(other));
      allow.splice(before === undefined ? 0 : allow.indexOf(before) + 1, 0, id);
    }
    if (allow.length !== (choice['allow'] as unknown[]).length) out = { ...out, [collection.key]: { ...choice, allow } };
  }
  return out;
}

/** Dependency order comes from the field declarations, even when the profile has no own items. */
function resolutionOrder(collections: readonly AnyCollection[]): AnyCollection[] {
  const byKey = new Map(collections.map(collection => [collection.key, collection] as const));
  const order: AnyCollection[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  function visit(key: string) {
    if (visited.has(key)) return;
    if (visiting.has(key)) throw new Error(`Collection dependency cycle: ${[...visiting, key].join(' -> ')}`);
    const collection = byKey.get(key);
    if (!collection) throw new Error(`Unknown collection dependency: ${[...visiting, key].join(' -> ')}`);
    visiting.add(key);
    for (const field of (collection.ownItem?.fields ?? []).flatMap(field => field.kind === 'list' ? field.fields : [field])) {
      if (field.kind === 'choice' && 'collection' in field.from) visit(field.from.collection);
    }
    visiting.delete(key);
    visited.add(key);
    order.push(collection);
  }

  for (const collection of collections) visit(collection.key);
  return order;
}

type FindKnown = (id: string, accepts: (entry: CollectionEntry<unknown>) => boolean) => boolean;

function knownOnFailure(collection: AnyCollection, choice: CollectionChoice, business: string): FindKnown {
  const platform = new Map(platformEntries(collection).map(entry => [entry.id, entry] as const));
  const own = new Set(choice.own?.flatMap(values => requestedOwnIds(collection, values).map(({ id }) => ownItemId(business, id))));
  return (id, accepts) => {
    const entry = platform.get(id);
    // An own item may have failed before it could be built. Its requested id is enough to avoid a secondary error.
    return entry ? accepts(entry) : own.has(id);
  };
}

export function resolveCollections(
  choices: CollectionChoices | undefined, { business, registries, assets }: ProfileSectionContext,
): SectionResult<ResolvedCollections> {
  const byKey = new Map(registries.collections.map(collection => [collection.key, collection] as const));
  const resolved = new Map<string, ResolvedCollection<unknown>>();
  const known = new Map<string, FindKnown>();
  const problems: FieldProblem[] = [];
  const lookup: CollectionLookup = (key, id, slotKey) => {
    const slot = slotKey === undefined ? undefined : byKey.get(key)?.slots.find(slot => slot.key === slotKey);
    if (slotKey !== undefined && !slot) return false;
    return known.get(key)?.(id, entry => slot?.accepts?.(entry.item) ?? true) ?? false;
  };

  for (const collection of resolutionOrder(registries.collections)) {
    const { key } = collection;
    const choice = choices && Object.hasOwn(choices, key) ? choices[key]! : {};
    // A build may read an item of a collection it chooses from: resolved first, by `resolutionOrder`.
    const item = (dependency: string, id: string) => resolved.get(dependency)?.get(id)?.item;
    // resolveCatalog has checked the section's gaps before it resolves (profile-completeness.ts).
    const result = resolveCollection<unknown>(collection, choice, { business, kinds: registries.kinds, lookup, assets, item, resolved: key => resolved.get(key), complete: true });
    if (result.ok === true) {
      resolved.set(key, result.collection);
      known.set(key, (id, accepts) => {
        const entry = result.collection.get(id);
        return entry !== undefined && accepts(entry);
      });
    } else {
      // The catalog reports the business id once, at its own path.
      problems.push(...prefixProblems(key, result.problems.filter(problem => problem.path !== 'business')));
      known.set(key, knownOnFailure(collection, choice, business));
    }
  }

  if (problems.length) return { ok: false, problems };
  const keys = Object.freeze([...resolved.keys()]);
  return {
    ok: true,
    value: Object.freeze({
      keys,
      get<Key extends string>(key: Key): ResolvedCollection<CollectionItem<Key>> {
        const collection = resolved.get(key);
        if (!collection) throw new Error(`Unknown collection ${key}`);
        return collection as ResolvedCollection<CollectionItem<Key>>;
      },
    }),
  };
}
