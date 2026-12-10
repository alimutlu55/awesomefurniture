import { CURRENT_PROFILE_VERSION, type StudioSettings } from './business-profile';
import { resolveCatalog, type Catalog } from './resolve-catalog';

export const PUBLIC_BUSINESS = 'furnidraw';

export interface StudioIdentity extends StudioSettings {
  readonly isPlatform: boolean;
}

export const PLATFORM_STUDIO: StudioIdentity = Object.freeze({
  name: 'FurniDraw',
  supportEmail: 'support@furnidraw.com',
  isPlatform: true,
});

export function studioOf(catalog: { readonly studio?: StudioSettings | undefined }): StudioIdentity {
  return catalog.studio
    ? Object.freeze({ ...catalog.studio, isPlatform: false })
    : PLATFORM_STUDIO;
}

let cached: Catalog | undefined;

/** Resolve on first use, once the registries and furniture creators are ready. */
export function platformCatalog(): Catalog {
  if (cached) return cached;
  const result = resolveCatalog({ schemaVersion: CURRENT_PROFILE_VERSION }, { business: PUBLIC_BUSINESS });
  if (result.ok === false) {
    throw new Error(`Invalid platform catalog: ${result.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
  }
  cached = result.catalog;
  return cached;
}
