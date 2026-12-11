import type { CatalogSource } from '../domain/catalog/active-catalog';
import { PUBLIC_BUSINESS } from '../domain/catalog/platform-catalog';
import { parseBusinessProfile } from '../infrastructure/serialization/business-profile-codec';
import profile from './furnidraw-profile.json';

/**
 * The public app's catalog source: FurniDraw is one configured studio, its identity read from its own profile file
 * (B66). The profile has a studio section and nothing else, so a new public design saves as before (D3). There is no
 * agreement, which means every feature, until B86 gives furnidraw its directory entry.
 */
export function furnidrawSource(): CatalogSource {
  return { business: PUBLIC_BUSINESS, profile: parseBusinessProfile(profile) };
}
