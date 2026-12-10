import { designLink } from './design-link';
import { startMarketing } from '../presentation/marketing/marketing';
import { createAnalyticsPlatform } from './analytics-platform';
import { cleanPath } from '../domain/analytics/analytics-validation';
import { furnitureOffer } from '../domain/furniture/furniture-offer';
import { catalogPort } from '../domain/catalog/catalog-port';
import { platformCatalog } from '../domain/catalog/platform-catalog';
import { activeCatalog } from '../domain/catalog/active-catalog';
import { knownItems } from '../domain/catalog/known-items';
import type { EditorScene } from '../application/projects/editor-scene';

// A share link for this page's catalog, for checks that build one in the page (scripts/check-make.cjs builds its own).
const shareLink = (scene: EditorScene, href: string, name?: string) => designLink(scene, href, knownItems(activeCatalog()), name);
(window as unknown as { __furniShareLink?: typeof shareLink }).__furniShareLink = shareLink;

// The marketing site's own analytics, first-party as the editor's: a page seen, and what is done on the wardrobe
// designer's Sketch (docs/analytics.md). The editor's visits carry the page they came from.
const analytics = createAnalyticsPlatform(new URL(location.href), () => null);
// The wardrobe designer's Sketch builds with the fittings the site offers (B23). The marketing site is the platform's own
// page, so its offer is the platform catalog's, as scripts/marketing-site.ts builds it.
const catalog = catalogPort(platformCatalog()), offer = furnitureOffer(catalog);
if (startMarketing({ track: (event, properties) => analytics.track(event, properties), offersFitting: offer.offersFitting, catalog })) analytics.track('landing_viewed', { page: cleanPath(location.pathname) ?? '/' });
