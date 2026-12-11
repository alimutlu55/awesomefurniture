import { designLink } from './design-link';
import { startMarketing } from '../presentation/marketing/marketing';
import { createAnalyticsPlatform } from './analytics-platform';
import { cleanPath } from '../domain/analytics/analytics-validation';
import { catalogPort } from '../domain/catalog/catalog-port';
import { resolveCatalog } from '../domain/catalog/resolve-catalog';
import { activeCatalog } from '../domain/catalog/active-catalog';
import { furnidrawSource } from './furnidraw';
import { knownItems } from '../domain/catalog/known-items';
import type { EditorScene } from '../application/projects/editor-scene';

// A share link for this page's catalog, for checks that build one in the page (scripts/check-make.cjs builds its own).
const shareLink = (scene: EditorScene, href: string, name?: string) => designLink(scene, href, knownItems(activeCatalog()), name);
(window as unknown as { __furniShareLink?: typeof shareLink }).__furniShareLink = shareLink;

// The marketing site's own analytics, first-party as the editor's: a page seen, and what is done on the wardrobe
// designer's Sketch (docs/analytics.md). The editor's visits carry the page they came from.
const analytics = createAnalyticsPlatform(new URL(location.href), () => null);
// The wardrobe designer's Sketch builds with what the site offers (B23). The marketing site is furnidraw's own page, so
// its catalog is furnidraw's profile, as scripts/marketing-site.ts builds it (B66).
const { business, profile } = furnidrawSource();
const resolved = resolveCatalog(profile, { business });
if (resolved.ok === false) throw new Error(`Invalid furnidraw profile: ${resolved.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
const catalog = catalogPort(resolved.catalog);
if (startMarketing({ track: (event, properties) => analytics.track(event, properties), catalog })) analytics.track('landing_viewed', { page: cleanPath(location.pathname) ?? '/' });
