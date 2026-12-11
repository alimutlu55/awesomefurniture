import { activeCatalog } from '../domain/catalog/active-catalog';
import { catalogPort, type CatalogPort } from '../domain/catalog/catalog-port';
import type { StudioSettings } from '../domain/catalog/business-profile';
import { featuresPort, type FeatureAudience, type FeaturesPort } from '../domain/features/feature-on';
import { specOffer, type SpecOffer } from '../application/spec/build-from-spec';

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

/** What a spec (a starter link, the welcome) is held to under the active catalog: its offer and the items it knows (B67). */
export function appSpecOffer(): SpecOffer {
  return specOffer(activeCatalog());
}

/** The installed profile's studio (furnidraw's own, or the business's). Fails closed: every installed profile has one (B66). */
export function appStudio(): StudioSettings {
  const { studio } = activeCatalog();
  if (!studio) throw new Error('The installed profile has no studio section.');
  return studio;
}
