import type { ResolvedCollections } from '../../catalogue/domain/resolved-catalog';
import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import type { CollectionEntry } from '../../catalogue/domain/collection-registry';
import type { CatalogForKnownItems } from '../../catalogue/domain/known-items';

export interface RetirementProblem extends FieldProblem {
  readonly collection: string;
  readonly id: string;
}

/**
 * Compares two resolved catalogs before publishing a new profile version (B37/B41).
 * Every item that `previous` offered (or already retired) must stay offered or retired in `next`,
 * so saved designs made under `previous` keep opening. An item `next` still knows must keep its values (B71):
 * a saved design keeps only the item's id, so new values take a new id and the old one is retired.
 * For an own item that is the field values the business wrote (`entry.values`), except its asset fields (pictures,
 * textures, swatches), so a new picture or asset host passes; for a platform or supplier item, the item itself.
 * The entry's `label` (a rename through `labels`) is never compared.
 */
export function checkRetirement(
  previous: CatalogForKnownItems,
  next: CatalogForKnownItems,
): readonly RetirementProblem[] {
  const prevCollections = previous.collections as ResolvedCollections<string>;
  const nextCollections = next.collections as ResolvedCollections<string>;
  const problems: RetirementProblem[] = [];

  for (const key of prevCollections.keys) {
    const prev = prevCollections.get(key);
    const curr = nextCollections.get(key);
    for (const entry of prev.offered) {
      if (!curr.isOffered(entry.id) && !curr.isRetired(entry.id)) {
        problems.push({
          path: `collections.${key}`,
          collection: key,
          id: entry.id,
          message: `"${entry.id}" in ${key} was offered before; retire it instead of removing it`,
        });
      }
    }
    for (const entry of prev.retired) {
      if (!curr.isOffered(entry.id) && !curr.isRetired(entry.id)) {
        problems.push({
          path: `collections.${key}`,
          collection: key,
          id: entry.id,
          message: `"${entry.id}" in ${key} was retired before and cannot be removed`,
        });
      }
    }
    for (const entry of [...prev.offered, ...prev.retired]) {
      const now = curr.get(entry.id);
      if (now && !sameValues(valuesOf(entry), valuesOf(now))) {
        problems.push({
          path: `collections.${key}.own`,
          collection: key,
          id: entry.id,
          message: `"${entry.id}" in ${key} changed under the same id: give the new values a new id and retire this one`,
        });
      }
    }
  }

  return Object.freeze(problems);
}

/** What a saved design depends on: an own item's written values, else the item. */
const valuesOf = (entry: CollectionEntry<unknown>): unknown => entry.values ?? entry.item;

/** Two items hold the same values: compared as data, whatever the order of their keys. */
function sameValues(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left).filter(k => left[k] !== undefined);
  if (keys.length !== Object.keys(right).filter(k => right[k] !== undefined).length) return false;
  return keys.every(k => Object.prototype.hasOwnProperty.call(right, k) && sameValues(left[k], right[k]));
}
