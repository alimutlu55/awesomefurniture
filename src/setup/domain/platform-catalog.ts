import { studioContext, type StudioContext } from '../../catalogue/domain/studio-context';
import { registryProfile } from './registry-profile';
import { resolveCatalog, type Catalog } from './resolve-catalog';

export const PUBLIC_BUSINESS = 'furnidraw';

let cached: Catalog | undefined;

/** The registries' catalog, resolved from their own complete profile (`registryProfile`, B91), for tests and build scripts:
 * it has no studio (the public app installs furnidraw's own profile, B66). Resolve on first use, once the registries and
 * furniture creators are ready. */
export function platformCatalog(): Catalog {
  if (cached) return cached;
  const result = resolveCatalog(registryProfile(), { business: PUBLIC_BUSINESS });
  if (result.ok === false) {
    throw new Error(`Invalid platform catalog: ${result.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
  }
  cached = result.catalog;
  return cached;
}

/** The public catalog's context (one object: the catalog and its context are memoized). */
export const platformStudio = (): StudioContext => studioContext(platformCatalog());
