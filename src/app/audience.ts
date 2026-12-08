import { activeCatalog } from '../domain/catalog/active-catalog';
import { catalogPort, type CatalogPort } from '../domain/catalog/catalog-port';
import { featuresPort, type FeatureAudience, type FeaturesPort } from '../domain/features/feature-on';

/** B39 hook: returns 'clients' until business staff sign in. */
export function sessionAudience(_session: unknown): FeatureAudience {
  return 'clients';
}

/** Feature switches for the active catalog and current session's audience. */
export function appFeatures(session: unknown): FeaturesPort {
  return featuresPort(activeCatalog(), sessionAudience(session));
}

/** Offered collections for the active catalog, passed into presentation pickers and lists. */
export function appCatalog(): CatalogPort {
  return catalogPort(activeCatalog());
}
