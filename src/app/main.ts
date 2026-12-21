import { startMarketing } from '../presentation/marketing/marketing';
import { createAnalyticsPlatform, referrerHost } from './analytics-platform';
import { cleanPath } from '../domain/analytics/analytics-validation';
import { readPageEntryAgreement } from './marketing-entry';
import { hasVisited } from '../infrastructure/analytics/visit-history';

// The page's entry is the only source (B86): the marketing pages carry the marketing-site entry (furnidraw's), the same
// one scripts/marketing-site.ts builds the figures under. Read only its agreement upfront so public pages do not load
// the full profile codec or domain registries until a visitor interacts with the Sketch drawing.
let agreement: readonly string[] | null = null;
try {
  agreement = readPageEntryAgreement(document);
} catch (error) {
  console.error(error);
}

// The marketing site's own analytics, first-party as the editor's: a page seen, and what is done on the wardrobe
// designer's Sketch. The editor's visits carry the page they came from. Sent only while the page's entry agrees
// `analytics`, as in the editor (B88).
const analytics = createAnalyticsPlatform(new URL(location.href), document, () => agreement?.includes('analytics') ?? false);
// The page's catalog, resolved once from its entry the first time a widget needs it.
let catalog: ReturnType<typeof readCatalog> | undefined;
const readCatalog = () => import('./marketing-catalog').then(({ loadMarketingCatalog }) => loadMarketingCatalog(document));
const loadCatalog = () => (catalog ??= readCatalog());

// Someone who has used the editor goes back to their latest design from the Sketch's button, not to a new one.
let returning = false;
try { returning = hasVisited(localStorage); } catch { /* storage blocked: a first visit */ }
if (agreement && startMarketing({ track: (event, properties) => analytics.track(event, properties), loadCatalog, returning })) {
  analytics.track('landing_viewed', {
    page: cleanPath(location.pathname) ?? '/',
    referrer_host: referrerHost(new URL(location.href), document.referrer),
  });
}
