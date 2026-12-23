import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';

/**
 * A collection's offer as a profile states it (B91): `allow` and `declined`, each a list of exact platform ids, together
 * every platform item once. Matched as sets. A glob or a layer would offer a platform item added later without anyone
 * choosing it, so neither is taken.
 */

/** Why an `allow` or `declined` entry is not an exact id, or undefined when it is one. */
export function patternProblem(entry: string): string | undefined {
  if (entry.startsWith('layer:')) return 'must be an exact id: a layer would offer every new item of it unasked';
  if (entry.includes('*')) return 'must be an exact id: a glob would offer every new item it matches unasked';
  return undefined;
}

/** Each id an offer lists more than once across `allow` and `declined`, at its later place: the one rule the codec's shape
 * check and the resolver share. */
export function repeatedIds(choice: { readonly allow?: unknown; readonly declined?: unknown }): FieldProblem[] {
  const listed = new Map<string, string>(), problems: FieldProblem[] = [];
  for (const list of ['allow', 'declined'] as const) {
    const entries = choice[list];
    if (!Array.isArray(entries)) continue;
    entries.forEach((entry: unknown, index) => {
      if (typeof entry !== 'string') return;
      const path = `${list}[${index}]`, earlier = listed.get(entry);
      if (earlier !== undefined) problems.push({ path, message: `"${entry}" is already listed at ${earlier}` });
      else listed.set(entry, path);
    });
  }
  return problems;
}

export interface OfferLists {
  readonly allow: ReadonlySet<string>;
  readonly declined: ReadonlySet<string>;
  readonly problems: readonly FieldProblem[];
}

/** The ids `allow` and `declined` name among `platformIds`, each once across both. An id that is no item is a typo, never
 * an empty list. */
export function offerLists(choice: { readonly allow?: readonly string[] | undefined; readonly declined?: readonly string[] | undefined },
  platformIds: readonly string[]): OfferLists {
  const known = new Set(platformIds), listed = new Map<string, string>(), problems: FieldProblem[] = [];
  const exact = (list: 'allow' | 'declined') => {
    const ids = new Set<string>();
    (choice[list] ?? []).forEach((entry, index) => {
      const path = `${list}[${index}]`, pattern = patternProblem(entry), earlier = listed.get(entry);
      if (pattern) problems.push({ path, message: pattern });
      else if (!known.has(entry)) problems.push({ path, message: 'matches no item' });
      else if (earlier !== undefined) problems.push({ path, message: `"${entry}" is already listed at ${earlier}` });
      else { listed.set(entry, path); ids.add(entry); }
    });
    return ids;
  };
  const allow = exact('allow'), declined = exact('declined');
  return { allow, declined, problems };
}
