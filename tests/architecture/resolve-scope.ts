import { readFileSync } from 'node:fs';
import type { CatalogSource } from '../../src/domain/catalog/active-catalog';
import { COLLECTIONS } from '../../src/domain/catalog/collections';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { FURNITURE } from '../../src/domain/furniture/furniture';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** A fixture business's profile and agreement, as the pilot directory lists them. */
export function fixtureBusiness(id: string): CatalogSource {
  const at = (name: string) => readFileSync(new URL(`../fixtures/businesses/${name}`, import.meta.url), 'utf8');
  const record = (JSON.parse(at('directory.json')) as { businesses: { id: string; profile: string; agreement: string[] }[] })
    .businesses.find(entry => entry.id === id)!;
  return { business: id, profile: deserializeBusinessProfile(at(record.profile)), agreement: record.agreement as CatalogSource['agreement'], assets: '/business-assets/' };
}

/** What a resolve gives, to compare across processes: every collection's known and offered ids and its defaults per slot
 * and kind, and each parameter's defaults per kind. */
export function resolvedSummary(source: CatalogSource) {
  const result = resolveCatalog(source.profile, { business: source.business, agreement: source.agreement, assets: '/business-assets/' });
  if (!result.ok) return { problems: result.problems };
  const { collections, parameters } = result.catalog;
  return {
    collections: Object.fromEntries(COLLECTIONS.map(collection => {
      const resolved = collections.get(collection.key);
      return [collection.key, {
        known: resolved.known.map(entry => entry.id), offered: resolved.offered.map(entry => entry.id),
        defaults: collection.slots.flatMap(slot => FURNITURE.map(kind => `${slot.key}.${kind.key}=${resolved.defaultFor(slot.key, kind.key) ?? ''}`)),
      }];
    })),
    parameters: parameters.list.map(({ key }) => [key, FURNITURE.map(kind => parameters.get(key).defaultFor(kind.key) ?? null)]),
  };
}
