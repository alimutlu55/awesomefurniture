import type { CatalogSource } from '../domain/catalog/active-catalog';
import { PUBLIC_BUSINESS } from '../domain/catalog/platform-catalog';
import { resolveCatalog, type Catalog } from '../domain/catalog/resolve-catalog';
import { parseBusinessProfile } from '../infrastructure/serialization/business-profile-codec';
import profile from '../../businesses/furnidraw/profile.json';

/**
 * The public app's catalog source: FurniDraw is one configured studio, its identity read from its own profile file
 * (B66). The profile has a studio section and nothing else, so a new public design saves as before (D3). There is no
 * agreement, which means every feature, until B86 gives furnidraw its directory entry.
 */
export function furnidrawSource(): CatalogSource {
  return { business: PUBLIC_BUSINESS, profile: parseBusinessProfile(profile) };
}

let cached: Catalog | undefined;

/** furnidraw's profile resolved, for a page or script that reads it without installing it (the marketing site, its
 * build, Playwright mounts). Resolved on first use, once the registries are ready; throws on an invalid profile. */
export function furnidrawCatalog(): Catalog {
  if (cached) return cached;
  const { business, profile } = furnidrawSource();
  const resolved = resolveCatalog(profile, { business });
  if (resolved.ok === false) {
    throw new Error(`Invalid furnidraw profile: ${resolved.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
  }
  return (cached = resolved.catalog);
}
