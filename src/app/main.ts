import { designLink } from './design-link';
import { startMarketing } from '../presentation/marketing/marketing';
import { createAnalyticsPlatform } from './analytics-platform';
import { cleanPath } from '../domain/analytics/analytics-validation';
import { activeCatalog, installCatalog } from '../domain/catalog/active-catalog';
import { readBusinessCatalogSource } from './business-entry';
import { appAgrees, appCatalog } from './audience';
import { knownItems } from '../domain/catalog/known-items';
import type { EditorScene } from '../application/projects/editor-scene';

// A share link for this page's catalog, for checks that build one in the page (scripts/check-make.cjs builds its own).
const shareLink = (scene: EditorScene, href: string, name?: string) => designLink(scene, href, knownItems(activeCatalog()), name);
(window as unknown as { __furniShareLink?: typeof shareLink }).__furniShareLink = shareLink;

// The marketing site's own analytics, first-party as the editor's: a page seen, and what is done on the wardrobe
// designer's Sketch (docs/analytics.md). The editor's visits carry the page they came from. Sent only while the installed
// entry agrees `analytics`, as in the editor (B88).
const analytics = createAnalyticsPlatform(new URL(location.href), () => null, document, () => appAgrees('analytics'));
// The page's entry is the only source (B86): the marketing pages carry the marketing-site entry (furnidraw's), the same
// one scripts/marketing-site.ts builds the figures under. The wardrobe designer's Sketch builds with what it offers
// (B23). Without an entry nothing starts, and the error is logged.
let installed = false;
try {
  installCatalog(readBusinessCatalogSource(document));
  installed = true;
} catch (error) {
  console.error(error);
}
if (installed && startMarketing({ track: (event, properties) => analytics.track(event, properties), catalog: appCatalog() })) analytics.track('landing_viewed', { page: cleanPath(location.pathname) ?? '/' });
