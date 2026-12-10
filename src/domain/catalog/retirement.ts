import type { FieldProblem } from '../construction/field-descriptors';
import type { ResolvedCollections } from './collections-section';
import type { CatalogForKnownItems } from './known-items';

export interface RetirementProblem extends FieldProblem {
  readonly collection: string;
  readonly id: string;
}

/**
 * Compares two resolved catalogs before publishing a new profile version (B37/B41).
 * Every item that `previous` offered (or already retired) must stay offered or retired in `next`,
 * so saved designs made under `previous` keep opening. An item `next` still knows must keep its values (B71):
 * a saved design keeps only the item's id, so new values take a new id and the old one is retired.
 * The entry's `label` and `picture` may change (renaming does not change what is built).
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
      if (now && !sameValues(entry.item, now.item)) {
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
