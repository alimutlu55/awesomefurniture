/**
 * Whether a person agreed to have the steps of their visits kept together under a random session id
 * (src/app/usage-consent.ts). Without a "yes" no such id is ever made: events are then only counted.
 * A choice holds for six months and only for the wording it was given to; until there is one, the banner asks.
 */
export type UsageChoice = 'yes' | 'no';
export interface UsageConsentRecord {
  readonly choice: UsageChoice;
  readonly at: number;
  /** The wording it answers (USAGE_CONSENT_TEXT). */
  readonly text: number;
}

/** Raise it whenever what the question says or what is recorded changes: earlier answers then no longer count. */
export const USAGE_CONSENT_TEXT = 1;
export const USAGE_CHOICE_MS = 183 * 86_400_000;
/** A session ends after this long without an event: the same half hour a visit is measured by. */
export const USAGE_SESSION_GAP_MS = 30 * 60_000;

export function readUsageConsent(value: unknown): UsageConsentRecord | null {
  if (!value || typeof value !== 'object') return null;
  const { choice, at, text } = value as Record<string, unknown>;
  if (choice !== 'yes' && choice !== 'no') return null;
  if (typeof at !== 'number' || !Number.isFinite(at) || typeof text !== 'number') return null;
  return { choice, at, text };
}

/** The choice that holds now; null when there is none, it is too old, or it answered another wording. */
export function usageChoice(record: UsageConsentRecord | null, now: number): UsageChoice | null {
  if (!record || record.text !== USAGE_CONSENT_TEXT) return null;
  // A clock set back never stretches a choice.
  return Math.abs(now - record.at) < USAGE_CHOICE_MS ? record.choice : null;
}
