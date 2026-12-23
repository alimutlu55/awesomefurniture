import type { CatalogSource } from '../setup/domain/catalog-source';
import type { FeatureKey } from '../setup/domain/features/feature-registry';
import { parseBusinessProfile } from '../setup/infrastructure/serialization/business-profile-codec';

export const BUSINESS_SCRIPT_ID = 'fd-business';

/** The start-up error when the page carries no entry: every page the build, the dev server and the Worker write has one
 * (B86), so the browser never falls back to a catalog of its own. */
export const NO_PAGE_ENTRY = 'This page has no studio entry.';

interface SerializedBusinessEntry {
  readonly id?: unknown;
  readonly agreement?: unknown;
  readonly assets?: unknown;
  readonly profile?: unknown;
}

/**
 * Reads and parses the page's `#fd-business`, written by the build, the dev server or the Worker (furnidraw's entry, or a
 * business's in its place). The page is the only source in the browser (B86): throws when the element is absent
 * (`NO_PAGE_ENTRY`) and on any malformed payload, so startup fails closed.
 */
export function readBusinessCatalogSource(doc: Pick<Document, 'getElementById'>): CatalogSource {
  const element = doc.getElementById(BUSINESS_SCRIPT_ID);
  if (!element) throw new Error(NO_PAGE_ENTRY);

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
