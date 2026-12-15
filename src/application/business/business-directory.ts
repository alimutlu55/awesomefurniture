import type { FeatureKey } from '../../domain/features/feature-registry';
import type { Catalog } from '../../domain/catalog/resolve-catalog';

/** Pre-resolved branding emitted at build time so the Worker never parses a profile JSON. */
export interface BusinessPageStudio {
  readonly name: string;
  readonly logo?: string | undefined;
  readonly accent?: string | undefined;
}

export interface BusinessEntry {
  readonly id: string;
  readonly agreement: readonly FeatureKey[];
  /** URL prefix ending in `/` on the business's own host. */
  readonly assets: string;
  /** Pre-resolved studio branding for the HTML shell and manifest. */
  readonly studio: BusinessPageStudio;
  /** The published profile's JSON, as stored. */
  readonly profile: string;
}

/** The business a server request is for (B90): its host's entry and that entry's resolved catalog. Every `/api/*`
 * handler is given it, never the active catalog (B06). */
export interface RequestBusiness {
  readonly entry: BusinessEntry;
  readonly catalog: Catalog;
}

/** What a host is served from (B89): its directory entry, a suspended record's name, or nothing. `canonicalHost`: the
 * host is one of the record's own but not its first (its canonical address), and is redirected there. */
export type HostAnswer =
  | { readonly kind: 'entry'; readonly entry: BusinessEntry; readonly canonicalHost?: string }
  | { readonly kind: 'unavailable'; readonly name: string }
  | { readonly kind: 'unknown' };

export interface BusinessDirectory {
  byHost(host: string): Promise<HostAnswer>;
}
