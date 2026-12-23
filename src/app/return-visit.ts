import { returnPrompt, KEEP_SAFE_SNOOZE_MS } from '../design/domain/project/next-step';
import { createGuestWork } from '../account/application/guest-work';
import { appCatalog, appStudio } from './audience';
import { createSessionStart } from '../editing/application/projects/editor-model';
import { daysAway } from '../usage/application/retention/visits';
import type { VisitHistory } from '../usage/infrastructure/visit-history';
import type { KeepWorkOffer, ReturnVisit } from '../account/presentation/retention/return-card.ports';
import type { SessionPlatform } from './session-bootstrap';

/**
 * Whether this start is someone coming back to their own work: away six hours or more, opening the
 * design they left as theirs (not a shared link, a design or spec in the address, a starter, the library, or right after
 * signing in while the "Add your earlier work?" question is open), and that design holds work. Automated browsers see
 * the card only with `?return=1`, as with the welcome; `?return=0` never shows it.
 */
export function returnVisitFor(url: URL, session: Pick<SessionPlatform, 'page' | 'draft' | 'user' | 'handover' | 'sharedSession'>,
  visits: VisitHistory, starter: boolean, automated = !!navigator.webdriver, allowDesignLink = true): Omit<ReturnVisit, 'designName'> | null {
  const asked = url.searchParams.get('return');
  if (asked === '0' || (automated && asked !== '1')) return null;
  const linked = allowDesignLink ? /(?:^#|&)(?:design|spec)=/.test(url.hash) : /(?:^#|&)spec=/.test(url.hash);
  const own = !linked && !starter && !session.sharedSession && url.searchParams.get('view') !== 'designs' && session.handover.status !== 'offer';
  const awayMs = asked === '1' ? Math.max(visits.visit.awayMs ?? 0, 86_400_000) : visits.visit.awayMs;
  const prompt = returnPrompt({ awayMs, resumable: own && createGuestWork({ studioCtx: session.page.studioCtx }).hasDesignWork(session.draft.document, appStudio(session.page).startingRoom,
    createSessionStart({ studioCtx: appCatalog(session.page) }).untouched(appStudio(session.page).startingRoom)),
    // No identity (cloud saving unavailable) means no account can be made now: the card does not offer one.
    guest: !!session.user?.is_anonymous, keepSafeSnoozed: visits.keepSafeSnoozed() });
  if (!prompt) return null;
  return { daysAway: daysAway(awayMs), keepSafe: prompt.keepSafe,
    snoozeKeepSafe: () => visits.snoozeKeepSafe(Date.now() + KEEP_SAFE_SNOOZE_MS) };
}

/**
 * A guest with cloud saving who was not reminded lately, and whose return card (if any) did not already offer an account,
 * may be offered one once this visit, after working a while (KEEP_WORK_AFTER_MS). Off in automated browsers unless
 * `?keepwork=1`; `?keepwork=0` never offers it.
 */
export function keepWorkFor(url: URL, session: Pick<SessionPlatform, 'user' | 'handover'>, visits: VisitHistory,
  returnVisit: Omit<ReturnVisit, 'designName'> | null, automated = !!navigator.webdriver): KeepWorkOffer | null {
  const asked = url.searchParams.get('keepwork');
  if (asked === '0' || (automated && asked !== '1')) return null;
  if (!session.user?.is_anonymous || session.handover.status === 'offer' || returnVisit?.keepSafe || visits.keepSafeSnoozed()) return null;
  return { snooze: () => visits.snoozeKeepSafe(Date.now() + KEEP_SAFE_SNOOZE_MS) };
}
