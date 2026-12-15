import { createAnalyticsClient } from '../infrastructure/analytics/analytics-client';
import { viewportClass, type AnalyticsEntrySource, type AnalyticsEventMap } from '../domain/analytics/analytics-events';
import { cleanPath } from '../domain/analytics/analytics-validation';
import { currentLanguage } from '../presentation/i18n/language';
import type { SessionPlatform } from './session-bootstrap';
import type { AnalyticsPort } from '../application/analytics/analytics-port';
import { daysAway, type Visit } from '../application/retention/visits';
import type { VisitTally } from '../application/analytics/visit-summary';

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
  visit?: Visit, referrer = ''): AnalyticsEventMap['editor_session_started'] {
  const hash = new URLSearchParams(url.hash.slice(1)), utm = (name: string) => url.searchParams.get('utm_' + name)?.slice(0, 64) ?? null;
  const entry_type: AnalyticsEventMap['editor_session_started']['entry_type'] = hash.has('design') ? 'design_hash' : hash.has('spec') ? 'spec_hash'
    : url.searchParams.get('view') === 'designs' ? 'library'
      : url.searchParams.has('session') ? 'shared_session'
        : starter ? `${starter}_starter` : platform.saved ? 'restored_cloud' : platform.deferCreation ? 'new' : 'restored_draft';
  const visits = visit ? { visit_number: visit.number, days_since_first_visit: visit.daysSinceFirst,
    days_since_last_visit: visit.awayMs === null ? null : daysAway(visit.awayMs) } : {};
  return { entry_type, utm_source: utm('source'), utm_medium: utm('medium'), utm_campaign: utm('campaign'),
    referrer_host: referrerHost(url, referrer), cloud_available: !!platform.client, ...visits };
}

/** Every event passes the visit's tally on its way out, so the visit can be summed up (`editor_session_summary`). */
export function withVisitTally<T extends AnalyticsPort>(analytics: T, tally: Pick<VisitTally, 'note'>): T {
  return { ...analytics, track(event, properties) { tally.note(event); analytics.track(event, properties); } };
}

/** The editor's analytics, sending to this site's own Worker (src/infrastructure/analytics/analytics-http.ts). `enabled`
 * is read each time an event is tracked or sent (the editor passes whether the installed catalog agrees `analytics`). */
export function createAnalyticsPlatform(
  url: URL,
  platform: () => Pick<SessionPlatform, 'client'> | null,
  page: Document,
  enabled: () => boolean,
) {
  const storage = (name: 'localStorage' | 'sessionStorage') => { try { return window[name]; } catch { return null; } };
  const allowed = analyticsAllowed(url, navigator as Navigator);
  return createAnalyticsClient({
    enabled: () => allowed && enabled(),
    fetch: (input, init) => fetch(input, init),
    accessToken: async () => (await platform()?.client?.auth.getSession())?.data.session?.access_token ?? null,
    local: storage('localStorage'), session: storage('sessionStorage'),
    context: () => ({ locale: currentLanguage(), viewport: viewportClass(window.innerWidth) }),
    entry: entryOf(url, page.referrer), page,
  });
}
