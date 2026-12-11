import type { KnownItems } from './known-items';

/**
 * Leaf lookup for the installed catalog's known items. Kept free of runtime imports so domain lookups such as
 * `getDecor` (which the server Worker reaches through the AI image contract) can read it without reaching
 * `active-catalog.ts`. Only `installCatalog` calls `useInstalledItems`.
 */
let current: KnownItems | undefined;
/** The items a catalog resolve reads while it runs (`whileResolving`): never the installed catalog (B87). */
let resolving: KnownItems | undefined;

/** What every lookup and `activeCatalog()` throw when nothing is installed (B87): there is no platform fallback. */
export const NO_CATALOG = 'No studio catalog is installed.';

/** The installed catalog's known items (during a resolve, the resolve's own); throws `NO_CATALOG` when nothing is
 * installed. */
export function installedItems(): KnownItems {
  const known = resolving ?? current;
  if (!known) throw new Error(NO_CATALOG);
  return known;
}

export function useInstalledItems(known: KnownItems): void {
  current = known;
}

/**
 * Runs a catalog resolve (`resolveCatalog`) with `known` answering every lookup it reaches, whatever is installed, and
 * restores the lookups after it, also when it throws. Nothing is installed: `activeCatalog()` is unchanged. A resolve
 * stamps and checks new pieces deep in the domain (hardware limits, own presets, defaults), so its lookups read the
 * registries it resolves from rather than a catalog that may not exist yet (B87).
 */
export function whileResolving<T>(known: KnownItems, run: () => T): T {
  const outer = resolving;
  resolving = known;
  try {
    return run();
  } finally {
    resolving = outer;
  }
}
