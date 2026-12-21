import type { StudioContext } from '../domain/catalog/studio-context';
import type { StudioSettings } from '../domain/catalog/business-profile';
import { featuresPort, type FeaturesPort } from '../domain/features/feature-on';
import type { FeatureKey } from '../domain/features/feature-registry';
import { createSpecOffer, type SpecOffer } from '../application/spec/build-from-spec';
import type { PageCatalog } from './page-catalog';
import { sessionAudience } from './session-audience';

export { sessionAudience };

/** Feature switches for the page's catalog and the current session's audience. */
export function appFeatures(page: PageCatalog, session: unknown): FeaturesPort {
  return featuresPort(page.catalog, sessionAudience(session));
}

/** Offered collections for the page's catalog, passed into presentation pickers and lists. */
export function appCatalog(page: PageCatalog): StudioContext {
  return page.studioCtx;
}

/** What a spec (a starter link, the welcome) is held to under the page's catalog: its offer and the items it knows (B67). */
export function appSpecOffer(page: PageCatalog): SpecOffer {
  return createSpecOffer(page.studioCtx);
}

/** The page profile's studio (furnidraw's own, or the business's). Fails closed: every profile has one (B66). */
export function appStudio(page: PageCatalog): StudioSettings {
  const { studio } = page.catalog;
  if (!studio) throw new Error("The page's profile has no studio section.");
  return studio;
}

/** Whether the page catalog's agreement (the operator's, not the audience's switches) includes a feature: what tells
 * furnidraw from a business (analytics, cloud saving, the /llms.txt lines) (B88). False before the page's catalog is
 * resolved, so a page whose entry failed has none of them. */
export function appAgrees(page: PageCatalog | null, key: FeatureKey): boolean {
  return !!page && page.catalog.features.get(key).agreed;
}
