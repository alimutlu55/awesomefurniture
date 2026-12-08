import { CURRENT_PROFILE_VERSION } from './business-profile';
import { resolveCatalog, type Catalog } from './resolve-catalog';

export const PUBLIC_BUSINESS = 'furnidraw';

let cached: Catalog | undefined;

/** Resolve on first use, once the registries and furniture creators are ready. */
export function platformCatalog(): Catalog {
  if (cached) return cached;
  const result = resolveCatalog({ schemaVersion: CURRENT_PROFILE_VERSION }, { business: PUBLIC_BUSINESS });
  if (result.ok === false) {
    throw new Error(`Invalid platform catalog: ${result.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
  }
  cached = result.catalog;
  return cached;
}
