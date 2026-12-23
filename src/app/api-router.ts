import { DESIGN_IMAGES } from '../pictures/application/projects/design-image';
import { createCreditRuntime, type CreditEnvironment } from '../account/infrastructure/credits/credit-environment';
import { handleCredits } from '../account/infrastructure/credits/credit-http';
import { createAccountRuntime, handleAccount, type AccountEnvironment } from '../account/infrastructure/account-http';
import { safeError } from '../kit/infrastructure/http/safe-error';
import { createAnalyticsRuntime, pruneAnalytics, serverAnalyticsFor, type AnalyticsEnvironment } from '../usage/infrastructure/analytics-store';
import { handleAnalytics } from '../usage/infrastructure/analytics-http';
import type { RequestBusiness } from '../setup/application/business/business-directory';
import { featureRefusal } from './api-features';
import { answerDesignImages, designImageJobs, imageCharge, type DesignImagesEnvironment } from './design-images';

export interface ApiEnvironment extends DesignImagesEnvironment, CreditEnvironment, AccountEnvironment, AnalyticsEnvironment {}

export interface ApiOptions {
  /** The request's business (B90): its host's entry and that entry's catalog. Required: the API never falls back to
   * the platform's. */
  business: RequestBusiness;
  allowTest?: boolean;
  /** The Worker's `context.waitUntil`: work that goes on when the response is sent, or the person has left. */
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
  try { return await handleRest(request, env, url, analytics, { allowTest, business, waitUntil }); }
  finally { waitUntil?.(analytics.drain()); }
}

async function handleRest(request: Request, env: ApiEnvironment, url: URL, analytics: ReturnType<typeof serverAnalyticsFor>,
  { allowTest, business, waitUntil }: ApiOptions & { allowTest: boolean }) {
  const credits = createCreditRuntime(env, url.origin, { allowTest, analytics });
  if (url.pathname === DESIGN_IMAGES || url.pathname.startsWith(DESIGN_IMAGES + '/')) return answerDesignImages(request, env, { credits, business, allowTest, waitUntil });
  return await handleCredits(request, credits, business.entry.id)
    ?? Response.json({ error: { code: 'NOT_FOUND', message: 'Unknown API endpoint.' } }, { status: 404 });
}

/**
 * The schedule: gives up on AI images that never ended and removes those kept long enough, gives back credits held by
 * requests that never finished, asks the payment provider about checkouts whose webhook has not arrived, and removes
 * analytics events older than 13 months. Each runs on its own, so one failing never stops the others.
 */
export async function runSchedule(env: ApiEnvironment) {
  const analytics = serverAnalyticsFor(env);
  const credits = createCreditRuntime(env, 'https://localhost', { analytics }), service = credits?.service;
  const images = designImageJobs(env, imageCharge(credits))?.jobs;
  const run = async (event: string, work: () => Promise<number>) => {
    try {
      const count = await work();
      if (count) console.info(JSON.stringify({ event, count }));
    } catch (error) {
      console.error(JSON.stringify({ event: event + '_failed', error: safeError(error) }));
    }
  };
  // Before the forgotten holds go back, so an image given up on says so instead of being made for ever.
  if (images) await run('design_images_given_up', images.endOverdue);
  if (service) {
    await run('credits_released_stale', service.releaseStale);
    await run('credits_reconciled', service.reconcile);
  }
  if (images) await run('design_images_expired', images.removeExpired);
  await run('analytics_pruned', () => pruneAnalytics(env));
  await analytics.drain();
}
