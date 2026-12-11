import type { FeatureKey } from '../features/feature-registry';
import type { BusinessProfile } from './business-profile';
import { NO_CATALOG, useInstalledItems } from './installed-items';
import { knownItems } from './known-items';
import { isProfileRecord } from './profile-shape';
import { resolveCatalog, type Catalog } from './resolve-catalog';

export interface CatalogSource {
  readonly business: string;
  readonly profile: BusinessProfile;
  readonly agreement?: readonly FeatureKey[] | undefined;
  /** URL prefix ending in `/` where this business's uploaded files live. */
  readonly assets?: string | undefined;
}

let installed: { readonly source: CatalogSource; readonly catalog: Catalog; readonly signature: string } | undefined;

/** JSON profile objects compare by content. Array order still matters for ordered choices. */
function signatureOf(source: CatalogSource): string {
  return JSON.stringify(source, (_, value: unknown) =>
    isProfileRecord(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
}

/** Installs the catalog and returns it: the same object `activeCatalog()` returns from now on (on the same source again,
 * the one already installed), so a worker that installs keeps it and passes it on. */
export function installCatalog(source: CatalogSource): Catalog {
  const signature = signatureOf(source);
  if (installed) {
    if (signature === installed.signature) return installed.catalog;
    throw new Error(`A different catalog is already installed for ${installed.source.business}`);
  }
  const { business, profile, agreement, assets } = source;
  const resolved = resolveCatalog(profile, { business, agreement, assets });
  if (resolved.ok === false) {
    const problems = resolved.problems.map(({ path, message }) => `${path || 'profile'}: ${message}`);
    throw new Error(`Invalid catalog: ${problems.join(', ')}`);
  }
  installed = { source: structuredClone(source), catalog: resolved.catalog, signature };
  useInstalledItems(knownItems(resolved.catalog));
  return resolved.catalog;
}

/** The installed catalog; throws `NO_CATALOG` when nothing is installed (B87). */
export function activeCatalog(): Catalog {
  if (!installed) throw new Error(NO_CATALOG);
  return installed.catalog;
}

/** The parsed profile and its business, ready to send to another runtime. */
export function installedCatalogSource(): CatalogSource | undefined {
  return installed && structuredClone(installed.source);
}
