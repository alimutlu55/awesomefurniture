import type { KnownItems } from './known-items';

/**
 * Leaf lookup for the installed catalog's known items. Kept free of runtime imports so domain lookups such as
 * `getDecor` (which the server Worker reaches through the AI image contract) can read it without reaching
 * `active-catalog.ts`. Only `installCatalog` calls `useInstalledItems`.
 */
let current: KnownItems | undefined;

export function installedItems(): KnownItems | undefined {
  return current;
}

export function useInstalledItems(known: KnownItems): void {
  current = known;
}
