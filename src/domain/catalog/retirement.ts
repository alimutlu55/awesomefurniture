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
 * so saved designs made under `previous` keep opening.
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
  }

  return Object.freeze(problems);
}
