import type { FeatureKey } from '../../domain/features/feature-registry';

export interface BusinessEntry {
  readonly id: string;
  readonly agreement: readonly FeatureKey[];
  /** URL prefix ending in `/` on the business's own host. */
  readonly assets: string;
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
