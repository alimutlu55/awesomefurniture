import { openVisit, readVisitRecord, type Visit, type VisitRecord } from '../application/retention/visits';

const KEY = 'furnidraw.visits';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/**
 * This browser's visits to the editor (src/usage/application/retention/visits.ts), in local storage. Nothing here leaves
 * the browser by itself: start-up adds the visit number to `editor_session_started` when analytics are allowed, and the
 * return card reads how long the person was away. Storage that cannot be read or written (a private window, a full
 * quota) leaves every visit a first visit, and never stops the editor.
 */
export function openVisitHistory(storage: Storage | null, now = Date.now()) {
  const read = (): VisitRecord | null => {
    try { return readVisitRecord(JSON.parse(storage?.getItem(KEY) ?? 'null')); } catch { return null; }
  };
  const write = (record: VisitRecord) => { try { storage?.setItem(KEY, JSON.stringify(record)); } catch { /* optional */ } };
  const opened = openVisit(read(), now);
  write(opened.record);
  return {
    visit: opened.visit as Visit,
    /** Marks the editor as in use now (the page is being hidden or closed), so the next visit measures from here. */
    touch(at = Date.now()) {
      const record = read() ?? opened.record;
      write({ ...record, last: Math.max(record.last, at) });
    },
    keepSafeSnoozed: (at = Date.now()) => (read()?.keepSafeUntil ?? 0) > at,
    snoozeKeepSafe(until: number) { write({ ...(read() ?? opened.record), keepSafeUntil: until }); },
  };
}
/** Whether this browser has opened the editor before, read without counting a visit (the marketing pages ask). */
export function hasVisited(storage: Storage | null): boolean {
  try { return readVisitRecord(JSON.parse(storage?.getItem(KEY) ?? 'null')) !== null; } catch { return false; }
}
export type VisitHistory = ReturnType<typeof openVisitHistory>;
