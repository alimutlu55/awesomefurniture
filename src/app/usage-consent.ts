import { USAGE_CONSENT_TEXT } from '../application/analytics/usage-consent';
import type { TrackEvent } from '../application/analytics/analytics-port';
import type { UsageConsentStore } from '../infrastructure/analytics/usage-consent-store';
import type { UsageConsentPort } from '../presentation/retention/usage-consent.ports';
import { analyticsAllowed } from './analytics-platform';

/**
 * The question whether a visit's steps may be kept together, for the editor to ask; null where it must not be asked:
 * the business measures nothing or has no privacy policy to point to here, or the browser asks not to be tracked.
 * Automated browsers are asked only with `?consent=1`; `?consent=0` never asks.
 */
export function usageConsentFor(url: URL, store: UsageConsentStore, track: TrackEvent, agreed: boolean,
  nav: Parameters<typeof analyticsAllowed>[1] = navigator): UsageConsentPort | null {
  const asked = url.searchParams.get('consent');
  if (!agreed || asked === '0' || (nav.webdriver && asked !== '1')) return null;
  const { doNotTrack = null, globalPrivacyControl = false } = nav;
  if (!analyticsAllowed(url, { webdriver: false, doNotTrack, globalPrivacyControl })) return null;
  return {
    choice: store.choice,
    shown() { track('usage_consent_shown', {}); },
    choose(choice, from, worked) {
      store.choose(choice);
      // After the choice is kept: a yes is the first event of its session, and the record that it was given.
      track('usage_consent_changed', { choice, from, worked, text_version: USAGE_CONSENT_TEXT });
    },
  };
}
