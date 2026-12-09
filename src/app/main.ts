import { designLink } from './design-link';
import { startMarketing } from '../presentation/marketing/marketing';
import { createAnalyticsPlatform } from './analytics-platform';
import { cleanPath } from '../domain/analytics/analytics-validation';

(window as unknown as { __furniShareLink?: typeof designLink }).__furniShareLink = designLink;

// The marketing site's own analytics, first-party as the editor's: a page seen, and what is done on the wardrobe
// designer's Sketch (docs/analytics.md). The editor's visits carry the page they came from.
const analytics = createAnalyticsPlatform(new URL(location.href), () => null);
if (startMarketing({ track: (event, properties) => analytics.track(event, properties) })) analytics.track('landing_viewed', { page: cleanPath(location.pathname) ?? '/' });
