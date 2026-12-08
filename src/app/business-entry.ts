import type { CatalogSource } from '../domain/catalog/active-catalog';
import type { FeatureKey } from '../domain/features/feature-registry';
import { parseBusinessProfile } from '../infrastructure/serialization/business-profile-codec';

export const BUSINESS_SCRIPT_ID = 'fd-business';

interface SerializedBusinessEntry {
  readonly id?: unknown;
  readonly agreement?: unknown;
  readonly assets?: unknown;
  readonly profile?: unknown;
}

/**
 * Reads and parses `#fd-business` embedded by the Worker or dev middleware.
 * Returns null on the public app (when the element is absent); throws on any malformed payload
 * so startup fails closed instead of falling back to the public catalog.
 */
export function readBusinessCatalogSource(doc: Pick<Document, 'getElementById'>): CatalogSource | null {
  const element = doc.getElementById(BUSINESS_SCRIPT_ID);
  if (!element) return null;

  const raw = JSON.parse(element.textContent ?? '') as SerializedBusinessEntry;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid business configuration payload.');
  }
  if (typeof raw.id !== 'string' || !raw.id) {
    throw new Error('Business configuration is missing id.');
  }
  if (!Array.isArray(raw.agreement) || !raw.agreement.every((key: unknown) => typeof key === 'string')) {
    throw new Error('Business configuration is missing agreement.');
  }
  if (typeof raw.assets !== 'string' || !raw.assets) {
    throw new Error('Business configuration is missing assets prefix.');
  }
  if (typeof raw.profile !== 'string' || !raw.profile) {
    throw new Error('Business configuration is missing profile.');
  }

  const profile = parseBusinessProfile(JSON.parse(raw.profile));
  return {
    business: raw.id,
    profile,
    agreement: raw.agreement as readonly FeatureKey[],
    assets: raw.assets,
  };
}
