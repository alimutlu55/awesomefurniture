import { resolve } from 'node:path';
import type { CatalogSource } from '../../src/setup/domain/catalog-source';
import { resolveCatalog, type Catalog } from '../../src/setup/domain/resolve-catalog';
import type { DirectoryRecord } from '../../src/setup/infrastructure/business/file-business-directory';
import { BUSINESS_ASSETS_PREFIX } from '../../src/setup/infrastructure/business/file-business-directory';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { marketingSiteEntry } from '../business-directory';

/** The entry that holds the marketing site (furnidraw's own record, B86), as Node scripts and tests read it. */
export interface SiteEntry {
  /** The normalized directory record, as the build writes it into `_businesses/index.json`. */
  readonly record: DirectoryRecord;
  /** The profile file's text, verbatim. */
  readonly rawProfile: string;
  /** What the page's `#fd-business` installs: the record's id, profile, agreement and the assets prefix. */
  readonly source: CatalogSource;
  /** The source resolved, as the page installs it. */
  readonly catalog: Catalog;
  /** The marketing site's canonical origin: `https://` and the entry's first own host (B89). */
  readonly origin: string;
}

const cached = new Map<string, Promise<SiteEntry>>();

/**
 * Reads `businesses/directory.json` (under `root`, the working directory by default), takes the one record that agrees
 * `marketing-site` and validates it with `loadValidatedBusiness`, as the build does. Throws when no record holds the
 * marketing site. The one way scripts, tests and the marketing build read furnidraw's entry (B86): `src/` never reads
 * `businesses/`.
 */
export function siteEntry(root = process.cwd()): Promise<SiteEntry> {
  const dir = resolve(root, 'businesses');
  let entry = cached.get(dir);
  if (!entry) {
    entry = load(dir);
    cached.set(dir, entry);
  }
  return entry;
}

async function load(dir: string): Promise<SiteEntry> {
  const validated = await marketingSiteEntry([dir]);
  if (!validated) throw new Error(`Business directory ${resolve(dir, 'directory.json')}: no entry holds the marketing site`);
  const { record, rawProfile } = validated;
  const source: CatalogSource = {
    business: record.id,
    profile: parseBusinessProfile(JSON.parse(rawProfile)),
    agreement: record.agreement,
    assets: BUSINESS_ASSETS_PREFIX,
  };
  const resolved = resolveCatalog(source.profile, { business: source.business, agreement: source.agreement, assets: source.assets });
  if (!resolved.ok) {
    throw new Error(`Invalid ${record.id} entry: ${resolved.problems.map(({ path, message }) => `${path}: ${message}`).join(', ')}`);
  }
  const [host] = record.hosts ?? [];
  if (!host) throw new Error(`Business directory ${resolve(dir, 'directory.json')}: the marketing site's entry ${record.id} lists no hosts`);
  return { record, rawProfile, source, catalog: resolved.catalog, origin: `https://${host}` };
}
