import { resolveCatalog, type Catalog } from './resolve-catalog';

let cached: Catalog | undefined;

/** Resolve on first use, once the registries and furniture creators are ready. */
export function platformCatalog(): Catalog {
  if (cached) return cached;
  const result = resolveCatalog({ schemaVersion: 1 }, { business: 'platform' });
  if (!result.ok) {
    throw new Error(`Invalid platform catalog: ${result.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
  }
  cached = result.catalog;
  return cached;
}
