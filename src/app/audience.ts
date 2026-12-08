import { activeCatalog } from '../domain/catalog/active-catalog';
import { featuresPort, type FeatureAudience, type FeaturesPort } from '../domain/features/feature-on';

/** B39 hook: returns 'clients' until business staff sign in. */
export function sessionAudience(_session: unknown): FeatureAudience {
  return 'clients';
}

/** Feature switches for the active catalog and current session's audience. */
export function appFeatures(session: unknown): FeaturesPort {
  return featuresPort(activeCatalog(), sessionAudience(session));
}
