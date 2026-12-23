import type { Catalog } from '../setup/domain/resolve-catalog';
import { featureOn } from '../setup/domain/features/feature-on';
import { FEATURES, featureForEndpoint, type FeatureKey } from '../setup/domain/features/feature-registry';
import { MAX_CREDITS_BODY, PAYMENT_WEBHOOK } from '../account/infrastructure/credits/credit-http';
import { readBoundedText } from '../kit/infrastructure/http/request-body';
import { sessionAudience } from './session-audience';

/** The audience the server checks features for: `sessionAudience`'s, which is `'clients'` until B39 signs staff in. */
export const API_AUDIENCE = sessionAudience(null);

/** The endpoints that belong to no feature (B90), with why: served on every entry, whatever its features. */
export const UNOWNED_ENDPOINTS: readonly { readonly path: string | RegExp; readonly why: string }[] = [
  { path: PAYMENT_WEBHOOK,
    why: 'A payment provider\'s signed notification: a payment allowed at checkout is credited even if credits are since switched off' },
  { path: '/api/security/csp-report', why: 'The browser\'s Content Security Policy reports, answered by protectRequest' },
];

export const unownedEndpoint = (path: string): boolean =>
  UNOWNED_ENDPOINTS.some(({ path: listed }) => typeof listed === 'string' ? listed === path : listed.test(path));

/** The answer to a request for a feature the business does not have: 403, the feature named. */
export const featureOff = (feature: FeatureKey): Response =>
  Response.json({ error: 'feature-off', feature }, { status: 403, headers: { 'Cache-Control': 'no-store' } });

/** The feature `/api/credits/spend` pays for (`paidAs` is the body's `feature`), or undefined when the body names none. */
async function spentFeature(request: Request): Promise<FeatureKey | undefined> {
  let body: unknown;
  try { body = JSON.parse(await readBoundedText(request.clone(), MAX_CREDITS_BODY)); } catch { return undefined; }
  const paid = body && typeof body === 'object' ? (body as { feature?: unknown }).feature : undefined;
  return typeof paid === 'string' ? FEATURES.find(entry => entry.paidAs === paid)?.key : undefined;
}

/**
 * Whether the request's business may use this endpoint (B90), checked before any handler runs, so a refused request
 * never reaches auth, Gemini or the ledger. An endpoint of a feature that is off answers `featureOff`; a spend also
 * answers it when the feature it pays for is off (technical drawings while `drawings` is off). Unowned endpoints and
 * paths no feature lists pass. Null when the request may go on.
 */
export async function featureRefusal(request: Request, path: string, catalog: Catalog): Promise<Response | null> {
  if (unownedEndpoint(path)) return null;
  const owner = featureForEndpoint(path)?.key as FeatureKey | undefined;
  if (!owner) return null;
  if (!featureOn(catalog, owner, API_AUDIENCE)) return featureOff(owner);
  if (path === '/api/credits/spend' && request.method === 'POST') {
    const paid = await spentFeature(request);
    if (paid && !featureOn(catalog, paid, API_AUDIENCE)) return featureOff(paid);
  }
  return null;
}
