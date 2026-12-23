import { handleDesignImage, type ImageServiceEnvironment } from '../pictures/infrastructure/gemini/design-image-handler';
import { createCreditRuntime, type CreditEnvironment } from '../account/infrastructure/credits/credit-environment';
import { handleCredits } from '../account/infrastructure/credits/credit-http';
import { featureCharge } from '../account/infrastructure/credits/image-charge';
import { createAccountRuntime, handleAccount, type AccountEnvironment } from '../account/infrastructure/account-http';
import { safeError } from '../kit/infrastructure/http/safe-error';
import { createAnalyticsRuntime, pruneAnalytics, serverAnalyticsFor, type AnalyticsEnvironment } from '../usage/infrastructure/analytics-store';
import { handleAnalytics } from '../usage/infrastructure/analytics-http';
import type { RequestBusiness } from '../setup/application/business/business-directory';
import { studioContext } from '../catalogue/domain/studio-context';
import { featureRefusal } from './api-features';

export interface ApiEnvironment extends ImageServiceEnvironment, CreditEnvironment, AccountEnvironment, AnalyticsEnvironment {}

export interface ApiOptions {
  /** The request's business (B90): its host's entry and that entry's catalog. Required: the API never falls back to
   * the platform's. */
  business: RequestBusiness;
  allowTest?: boolean;
  /** The Worker's `context.waitUntil`: what is finished though the response is sent, or nobody is there to have it. */
  waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
}

/** Every `/api/*` request, in the Worker and in the Vite dev server alike. Null for any other path. */
export async function handleApi(request: Request, env: ApiEnvironment, { business, allowTest = false, waitUntil }: ApiOptions): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return null;
  // Each endpoint belongs to a feature, checked before any handler (B90): the page is never trusted.
  const refused = await featureRefusal(request, url.pathname, business.catalog);
  if (refused) return refused;
  if (url.pathname.startsWith('/api/account/')) return handleAccount(request, createAccountRuntime(env));
  if (url.pathname === '/api/analytics') return handleAnalytics(request, createAnalyticsRuntime(env, { allowTest }), business.entry.id);
  const analytics = serverAnalyticsFor(env, { allowTest });
  try { return await handleRest(request, env, url, analytics, { business, allowTest, waitUntil }); }
  finally { waitUntil?.(analytics.drain()); }
}

async function handleRest(request: Request, env: ApiEnvironment, url: URL, analytics: ReturnType<typeof serverAnalyticsFor>,
  { business, allowTest = false, waitUntil }: ApiOptions) {
  const credits = createCreditRuntime(env, url.origin, { allowTest, analytics });
  // An image is always paid for: without a credit runtime the charge refuses before Gemini is called.
  if (url.pathname === '/api/design-images') {
    // The design is read with the request business's items (B90), never the platform's.
    const answer = handleDesignImage(request, env, fetch, featureCharge(credits, 'ai-image'), { allowMock: allowTest, studioCtx: studioContext(business.catalog) });
    // Seen to its end when the person leaves too: that is when their credits are given back.
    waitUntil?.(answer);
    return answer;
  }
  return await handleCredits(request, credits, business.entry.id)
    ?? Response.json({ error: { code: 'NOT_FOUND', message: 'Unknown API endpoint.' } }, { status: 404 });
}

/**
 * The schedule: gives back credits held by image requests that never finished (a crashed or timed-out Worker), asks
 * the payment provider about checkouts whose webhook has not arrived, and removes analytics events older than 13 months.
 * Each runs on its own, so one failing never stops the others.
 */
export async function sweepCredits(env: ApiEnvironment) {
  const analytics = serverAnalyticsFor(env);
  const service = createCreditRuntime(env, 'https://localhost', { analytics })?.service;
  const run = async (event: string, work: () => Promise<number>) => {
    try {
      const count = await work();
      if (count) console.info(JSON.stringify({ event, count }));
    } catch (error) {
      console.error(JSON.stringify({ event: event + '_failed', error: safeError(error) }));
    }
  };
  if (service) {
    await run('credits_released_stale', service.releaseStale);
    await run('credits_reconciled', service.reconcile);
  }
  await run('analytics_pruned', () => pruneAnalytics(env));
  await analytics.drain();
}
