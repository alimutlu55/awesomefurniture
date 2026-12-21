import type { FeatureKey } from '../features/feature-registry';
import type { BusinessProfile } from './business-profile';
import { resolveCatalog, type Catalog } from './resolve-catalog';

/** What a catalog is resolved from: a business and its profile, as the page's entry, a request's business or a worker's
 * first message gives them. Plain data, so it can be sent to another runtime, which resolves its own catalog from it. */
export interface CatalogSource {
  readonly business: string;
  readonly profile: BusinessProfile;
  readonly agreement?: readonly FeatureKey[] | undefined;
  /** URL prefix ending in `/` where this business's uploaded files live. */
  readonly assets?: string | undefined;
}

/**
 * The catalog a runtime works with, resolved from its source where the runtime starts (the editor's page, a worker, a
 * server request) and passed down from there: nothing keeps it in a shared place, and nothing falls back to the platform
 * (B87). A profile that does not resolve throws, naming each problem.
 */
export function catalogFromSource(source: CatalogSource): Catalog {
  const { business, profile, agreement, assets } = source;
  const resolved = resolveCatalog(profile, { business, agreement, assets });
  if (resolved.ok === false) {
    const problems = resolved.problems.map(({ path, message }) => `${path || 'profile'}: ${message}`);
    throw new Error(`Invalid catalog: ${problems.join(', ')}`);
  }
  return resolved.catalog;
}
