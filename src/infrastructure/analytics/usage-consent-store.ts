import { readUsageConsent, usageChoice, USAGE_CONSENT_TEXT, USAGE_SESSION_GAP_MS, type UsageChoice, type UsageConsentRecord }
  from '../../application/analytics/usage-consent';

const CHOICE = 'furnidraw.usage-consent', SESSION = 'furnidraw.usage-session';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
interface Session { readonly id: string; readonly last: number }

/**
 * The person's answer (local storage, so it is not asked again) and, only while it is yes, the session id (session
 * storage: this tab, until it closes or half an hour passes without an event). Where storage is blocked both last as
 * long as the page.
 */
export function openUsageConsentStore({ local, session, now = Date.now, randomId = () => crypto.randomUUID() }: {
  local: Store | null; session: Store | null; now?: (() => number) | undefined; randomId?: (() => string) | undefined;
}) {
  const read = (store: Store | null, key: string): unknown => {
    try { return JSON.parse(store?.getItem(key) ?? 'null'); } catch { return null; }
  };
  const write = (store: Store | null, key: string, value: object) => { try { store?.setItem(key, JSON.stringify(value)); } catch { /* this page only */ } };
  const forget = () => { current = null; try { session?.removeItem(SESSION); } catch { /* storage is blocked: nothing was kept */ } };
  const readSession = (): Session | null => {
    const value = read(session, SESSION) as Partial<Session> | null;
    return typeof value?.id === 'string' && /^[A-Za-z0-9-]{8,128}$/.test(value.id) && typeof value.last === 'number' ? { id: value.id, last: value.last } : null;
  };
  let memory: UsageConsentRecord | null = null, current: Session | null = null;
  // Read each time, so a choice changed in another tab holds here too.
  const record = () => readUsageConsent(read(local, CHOICE)) ?? memory;
  const keep = (choice: UsageChoice) => { memory = { choice, at: now(), text: USAGE_CONSENT_TEXT }; write(local, CHOICE, memory); };
  return {
    choice: () => usageChoice(record(), now()),
    choose(choice: UsageChoice) { keep(choice); if (choice === 'no') forget(); },
    /** The session an event belongs to; null, and nothing kept, unless the person said yes. */
    sessionId(): string | null {
      if (usageChoice(record(), now()) !== 'yes') { if (current) forget(); return null; }
      const at = now(), before = current ?? readSession();
      current = { id: before && Math.abs(at - before.last) < USAGE_SESSION_GAP_MS ? before.id : randomId(), last: at };
      write(session, SESSION, current);
      return current.id;
    },
  };
}
export type UsageConsentStore = ReturnType<typeof openUsageConsentStore>;
