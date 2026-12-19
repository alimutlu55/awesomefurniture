import type { AnalyticsPort } from '../../application/analytics/analytics-port';
import type { AnalyticsEntrySource, AnalyticsEnvelope, AnalyticsViewport } from '../../domain/analytics/analytics-events';
import { ANALYTICS_LIMITS, cleanProperties } from '../../domain/analytics/analytics-validation';

export interface AnalyticsClientOptions {
  /** Read each time an event is tracked or sent; false sends nothing (automated browsers, Do Not Track, Global Privacy
   * Control, a catalog that does not agree `analytics` or none installed yet): see src/app/analytics-platform.ts. */
  enabled(): boolean;
  fetch: typeof fetch;
  /** The session this visit's events share, only while the person agrees to it (usage-consent-store.ts); else null. */
  sessionId?: (() => string | null) | undefined;
  context(): { locale: string; viewport: AnalyticsViewport };
  entry: { source: AnalyticsEntrySource; referrerPath: string | null };
  /** Page events that send the queue at once: `pagehide`, and `visibilitychange` when hidden. */
  page?: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'> | undefined;
  endpoint?: string | undefined;
  intervalMs?: number | undefined;
  randomId?: (() => string) | undefined;
  now?: (() => number) | undefined;
}

const QUEUE_LIMIT = 200, BATCH_SIZE = 20;

/**
 * Batches events in memory and sends them first-party to `POST /api/analytics`: every 5 seconds, at 20 events, and when
 * the page is hidden (a `keepalive` request, which outlives the page). Failures are swallowed: analytics never
 * interrupts designing. Nothing is read from or kept in the browser here, and no event says who sent it. A batch that
 * cannot be sent is tried once more with the next one.
 */
export function createAnalyticsClient(options: AnalyticsClientOptions): AnalyticsPort & { dispose(): void } {
  const randomId = options.randomId ?? (() => crypto.randomUUID()), now = options.now ?? Date.now;
  const endpoint = options.endpoint ?? '/api/analytics';
  let queue: { envelope: AnalyticsEnvelope; tries: number }[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  let disposed = false, started = false;

  async function send(batch: typeof queue, keepalive: boolean) {
    let body = JSON.stringify({ events: batch.map(item => item.envelope) });
    // A batch over the Worker's limit loses its newest events rather than being refused whole.
    while (body.length > ANALYTICS_LIMITS.batchBytes && batch.length > 1) {
      batch = batch.slice(0, -1); body = JSON.stringify({ events: batch.map(item => item.envelope) });
    }
    try {
      const response = await options.fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive, credentials: 'omit' });
      if (response.status >= 500) throw new Error('retry');
    } catch {
      const retry = batch.filter(item => item.tries < 1).map(item => ({ ...item, tries: item.tries + 1 }));
      queue = [...retry, ...queue].slice(-QUEUE_LIMIT);
    }
  }
  function flush(keepalive = false) {
    if (!queue.length) return;
    if (!options.enabled()) { queue = []; return; }
    // Turned off since an event was queued: it is counted, no longer as part of a visit.
    if (!options.sessionId?.()) queue = queue.map(({ tries, envelope: { sessionId: _left, ...envelope } }) => ({ tries, envelope }));
    const batch = queue.splice(0, Math.min(queue.length, ANALYTICS_LIMITS.batchEvents));
    void send(batch, keepalive);
  }
  const onHide = () => flush(true);
  const onVisibility = () => { if (options.page?.visibilityState === 'hidden') flush(true); };
  // The timer and page events start with the first event sent, so a client that never sends (analytics off, or not
  // agreed) listens to nothing.
  function start() {
    if (started) return;
    started = true;
    timer = setInterval(() => flush(), options.intervalMs ?? 5000);
    options.page?.addEventListener('pagehide', onHide);
    options.page?.addEventListener('visibilitychange', onVisibility);
  }
  if (options.enabled()) start();
  return {
    track(event, properties) {
      if (disposed) return;
      try {
        if (!options.enabled()) return;
        start();
        const context = options.context(), sessionId = options.sessionId?.();
        queue.push({ tries: 0, envelope: {
          eventId: randomId(), ...(sessionId ? { sessionId } : {}), event, occurredAt: new Date(now()).toISOString(),
          context: { ...context, entrySource: options.entry.source, referrerPath: options.entry.referrerPath },
          properties: cleanProperties(properties) as AnalyticsEnvelope['properties'],
        } });
        if (queue.length > QUEUE_LIMIT) queue = queue.slice(-QUEUE_LIMIT);
        if (queue.length >= BATCH_SIZE) flush();
      } catch { /* Analytics never breaks the editor. */ }
    },
    flush: () => flush(true),
    dispose() {
      if (disposed) return;
      flush(true); disposed = true;
      if (timer) clearInterval(timer);
      options.page?.removeEventListener('pagehide', onHide);
      options.page?.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
