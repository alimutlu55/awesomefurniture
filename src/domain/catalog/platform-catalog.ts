import { CURRENT_PROFILE_VERSION } from './business-profile';
import { resolveCatalog, type Catalog } from './resolve-catalog';

export const PUBLIC_BUSINESS = 'furnidraw';

let cached: Catalog | undefined;

/** The registries' catalog, resolved from an empty profile, for tests and build scripts: it has no studio (the public
 * app installs furnidraw's own profile, B66). Resolve on first use, once the registries and furniture creators are ready. */
export function platformCatalog(): Catalog {
  if (cached) return cached;
  const result = resolveCatalog({ schemaVersion: CURRENT_PROFILE_VERSION }, { business: PUBLIC_BUSINESS });
  if (result.ok === false) {
    throw new Error(`Invalid platform catalog: ${result.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
  }
  cached = result.catalog;
  return cached;
}
