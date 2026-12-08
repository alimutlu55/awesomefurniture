import type { FeatureKey } from '../../domain/features/feature-registry';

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

export type HostAnswer =
  | { readonly kind: 'platform' }
  | { readonly kind: 'business'; readonly business: BusinessEntry }
  | { readonly kind: 'unavailable'; readonly name: string }
  | { readonly kind: 'unknown' };

export interface BusinessDirectory {
  byHost(host: string): Promise<HostAnswer>;
}
