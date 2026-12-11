import type { BusinessEntry, RequestBusiness } from '../../application/business/business-directory';
import { resolveCatalog, type Catalog } from '../../domain/catalog/resolve-catalog';
import { parseBusinessProfile } from '../serialization/business-profile-codec';

/** The last catalog resolved for each business id, with what it was resolved from. */
const resolved = new Map<string, { readonly from: string; readonly catalog: Catalog }>();

/** What an entry's catalog is resolved from: a new deploy's profile or agreement is resolved again. */
const sourceOf = (entry: BusinessEntry) => JSON.stringify([entry.agreement, entry.assets, entry.profile]);

/**
 * An entry's resolved catalog (B90), as the page installs it: `parseBusinessProfile` of the profile text, then
 * `resolveCatalog` with the entry's id, agreement and assets. Resolved once per isolate for each id and profile text;
 * the catalog is passed to the server code, never installed (`active-catalog.ts` stays out of the Worker, B06).
 * Throws when the profile does not resolve (the build has already refused such a profile), after logging the business
 * id, so the request answers 500 with its request id as any thrown error does.
 */
export function entryCatalog(entry: BusinessEntry): Catalog {
  const from = sourceOf(entry);
  const known = resolved.get(entry.id);
  if (known?.from === from) return known.catalog;
  let problems: readonly string[];
  try {
    const result = resolveCatalog(parseBusinessProfile(JSON.parse(entry.profile)), {
      business: entry.id, agreement: entry.agreement, assets: entry.assets,
    });
    if (result.ok) {
      resolved.set(entry.id, { from, catalog: result.catalog });
      return result.catalog;
    }
    problems = result.problems.map(problem => problem.path || 'profile');
  } catch (error) {
    problems = [error instanceof SyntaxError ? 'profile: invalid JSON' : 'profile: does not parse'];
  }
  console.error(JSON.stringify({ event: 'business_catalog_failed', business: entry.id, problems: problems.slice(0, 20) }));
  throw new Error(`The profile of business ${entry.id} does not resolve.`);
}

/** The request's business for an entry: the entry and its resolved catalog. */
export function requestBusiness(entry: BusinessEntry): RequestBusiness {
  return { entry, catalog: entryCatalog(entry) };
}
