import { createAnalyticsClient } from '../usage/infrastructure/analytics-client';
import { viewportClass, type AnalyticsEntrySource, type AnalyticsEventMap } from '../usage/domain/analytics-events';
import { cleanPath } from '../usage/domain/analytics-validation';
import { currentLanguage } from '../kit/presentation/i18n/language';
import { libraryPage } from './library-address';
import type { SessionPlatform } from './session-bootstrap';

type Navigator = Pick<globalThis.Navigator, 'webdriver'> & { doNotTrack?: string | null; globalPrivacyControl?: boolean };

/**
 * Analytics stay off in automated browsers (Playwright checks would fill the table; `?analytics=1` turns them on for a
 * check of the pipeline itself) and for visitors who ask not to be tracked (Do Not Track, Global Privacy Control).
 */
export function analyticsAllowed(url: URL, nav: Navigator): boolean {
  if (url.searchParams.get('analytics') === '0') return false;
  if (nav.webdriver && url.searchParams.get('analytics') !== '1') return false;
  return !(nav.doNotTrack === '1' || nav.globalPrivacyControl === true);
}

/** How the visitor arrived: a link in the address, one of this site's own pages, another site, or typed in. */
export function entryOf(url: URL, referrer: string): { source: AnalyticsEntrySource; referrerPath: string | null } {
  let from: URL | null = null;
  try { from = referrer ? new URL(referrer) : null; } catch { /* not a URL */ }
  const sameSite = !!from && from.origin === url.origin;
  const referrerPath = sameSite ? cleanPath(from!.pathname) : null;
  const hash = new URLSearchParams(url.hash.slice(1));
  if (hash.has('design')) return { source: 'design_link', referrerPath };
  if (hash.has('spec')) return { source: 'spec_link', referrerPath };
  if (url.searchParams.has('session') || url.searchParams.has('project')) return { source: 'shared_session', referrerPath };
  if (sameSite && referrerPath && !/^\/editor(?:\.html|\/)?/.test(referrerPath)) return { source: 'marketing_page', referrerPath };
  return { source: from && !sameSite ? 'external' : 'direct', referrerPath };
}

/** The other site a visitor came from, by host alone (`google.com`, `reddit.com`, an app's `com.google.android.gm`): never
 * its path or query, which can carry a search or a person's details. Null when typed in, from this site, or unreadable. */
export function referrerHost(url: URL, referrer: string): string | null {
  let from: URL | null = null;
  try { from = referrer ? new URL(referrer) : null; } catch { /* not a URL */ }
  if (!from || from.origin === url.origin) return null;
  const host = from.hostname.toLowerCase().replace(/^www\./, '');
  return /^[a-z0-9](?:[a-z0-9.-]{0,98}[a-z0-9])?$/.test(host) ? host : null;
}

/** What `editor_session_started` says about this visit, read once at start-up. */
export function sessionStart(url: URL, platform: Pick<SessionPlatform, 'client' | 'draft' | 'saved' | 'deferCreation'>, starter?: 'wardrobe' | 'kitchen' | null,
  referrer = ''): AnalyticsEventMap['editor_session_started'] {
  const hash = new URLSearchParams(url.hash.slice(1)), utm = (name: string) => url.searchParams.get('utm_' + name)?.slice(0, 64) ?? null;
  const entry_type: AnalyticsEventMap['editor_session_started']['entry_type'] = hash.has('design') ? 'design_hash' : hash.has('spec') ? 'spec_hash'
    : libraryPage(url) ? 'library'
      : url.searchParams.has('session') ? 'shared_session'
        : starter ? `${starter}_starter` : platform.saved ? 'restored_cloud' : platform.deferCreation ? 'new' : 'restored_draft';
  return { entry_type, utm_source: utm('source'), utm_medium: utm('medium'), utm_campaign: utm('campaign'),
    referrer_host: referrerHost(url, referrer), cloud_available: !!platform.client };
}

/** The visitor ids earlier versions kept in the browser, taken out of it on the next visit. */
function forgetVisitorIds() {
  try { localStorage.removeItem('furnidraw.analytics.id'); } catch { /* storage is blocked: nothing was kept */ }
  try { sessionStorage.removeItem('furnidraw.analytics.tab'); } catch { /* storage is blocked: nothing was kept */ }
}

/** The editor's analytics, sending to this site's own Worker (src/usage/infrastructure/analytics-http.ts): counts of
 * what is used, with no id of the visitor. `sessionId` (the editor's only) joins one visit's events once the person has
 * agreed (usage-consent.ts). `enabled` is
 * read each time an event is tracked or sent (the editor passes whether the installed catalog agrees `analytics`). */
export function createAnalyticsPlatform(url: URL, page: Document, enabled: () => boolean, sessionId?: () => string | null) {
  forgetVisitorIds();
  const allowed = analyticsAllowed(url, navigator as Navigator);
  return createAnalyticsClient({
    enabled: () => allowed && enabled(), sessionId,
    fetch: (input, init) => fetch(input, init),
    context: () => ({ locale: currentLanguage(), viewport: viewportClass(window.innerWidth) }),
    entry: entryOf(url, page.referrer), page,
  });
}
