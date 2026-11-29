/**
 * Visits to the editor in one browser: the first, the last moment of use, and how many there have been. A visit is
 * a stretch of use with no gap of half an hour or more (the usual definition), so a reload or a second tab is the same
 * visit and coming back after lunch is a new one. Kept only in this browser (src/infrastructure/analytics/visit-history.ts):
 * it answers "is this person coming back?" for the return card and for the retention views (docs/retention.md).
 */
export interface VisitRecord {
  /** When this browser first opened the editor (ms since the epoch). */
  readonly first: number;
  /** The last moment the editor was in use. */
  readonly last: number;
  /** Visits so far, this one included. */
  readonly number: number;
  /** Until when the person asked not to be reminded to keep their work in an account. */
  readonly keepSafeUntil?: number | undefined;
}

/** This visit, as start-up sees it. */
export interface Visit {
  readonly number: number;
  /** Whole days since the browser's first visit (0 on the first day). */
  readonly daysSinceFirst: number;
  /** How long the editor was left before this visit: null on the very first visit. */
  readonly awayMs: number | null;
}

export const VISIT_GAP_MS = 30 * 60_000;
const DAY_MS = 86_400_000;

/** The record after opening the editor at `now`, and the visit that makes. A clock set back counts as no time away. */
export function openVisit(previous: VisitRecord | null, now: number): { record: VisitRecord; visit: Visit } {
  if (!previous) return { record: { first: now, last: now, number: 1 }, visit: { number: 1, daysSinceFirst: 0, awayMs: null } };
  const away = Math.max(0, now - previous.last);
  const number = away >= VISIT_GAP_MS ? previous.number + 1 : previous.number;
  const first = Math.min(previous.first, now);
  return {
    record: { ...previous, first, last: Math.max(previous.last, now), number },
    visit: { number, daysSinceFirst: Math.floor((now - first) / DAY_MS), awayMs: number === 1 && away < VISIT_GAP_MS ? null : away },
  };
}

/** A stored value read back: anything malformed is no record at all, so a damaged entry starts over at visit 1. */
export function readVisitRecord(value: unknown): VisitRecord | null {
  if (!value || typeof value !== 'object') return null;
  const { first, last, number, keepSafeUntil } = value as Record<string, unknown>;
  const time = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0;
  if (!time(first) || !time(last) || typeof number !== 'number' || !Number.isInteger(number) || number < 1) return null;
  return { first: Math.min(first, last), last, number, ...(time(keepSafeUntil) ? { keepSafeUntil } : {}) };
}

/** "Away" in whole days for analytics and copy: hours round down to 0. */
export const daysAway = (awayMs: number | null): number => awayMs === null ? 0 : Math.floor(awayMs / DAY_MS);
