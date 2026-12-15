/**
 * Lightweight page-entry reader for public marketing pages (B86): validates `#fd-business` and reads its agreement
 * without pulling the full profile codec or domain registries into the initial marketing bundle.
 */
export const MARKETING_BUSINESS_SCRIPT_ID = 'fd-business';
export const MARKETING_NO_PAGE_ENTRY = 'This page has no studio entry.';

interface RawPageEntry {
  readonly id?: unknown;
  readonly agreement?: unknown;
  readonly assets?: unknown;
  readonly profile?: unknown;
}

/** Reads and validates the page's `#fd-business` envelope and returns its agreement keys; fails closed when missing. */
export function readPageEntryAgreement(
  doc: { getElementById(id: string): { readonly textContent: string | null } | null },
): readonly string[] {
  const element = doc.getElementById(MARKETING_BUSINESS_SCRIPT_ID);
  if (!element) throw new Error(MARKETING_NO_PAGE_ENTRY);

  const raw = JSON.parse(element.textContent ?? '') as RawPageEntry;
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
  return raw.agreement;
}
