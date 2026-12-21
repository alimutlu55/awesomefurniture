/**
 * The platform's catalog for a test (B87): resolved from `{ business: PUBLIC_BUSINESS, profile: registryProfile() }`, the
 * profile `platformCatalog()` resolves (B91: the registries' own complete profile). Nothing holds a catalog for the
 * process: a test passes these down as the editor passes its page's catalog, one import:
 *
 *   import { PLATFORM_KNOWN } from '../helpers/platform-catalog';        (tests/architecture/*.test.ts)
 *   const { PLATFORM_KNOWN } = require('./helpers/platform-catalog.cjs'); (tests/*.test.cjs)
 *
 * A test of a business resolves its own with `catalogFromSource`.
 */
import { catalogFromSource, type CatalogSource } from '../../src/domain/catalog/catalog-source';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { knownItems } from '../../src/domain/catalog/known-items';
import { PUBLIC_BUSINESS } from '../../src/domain/catalog/platform-catalog';
import { registryProfile } from '../../src/domain/catalog/registry-profile';
import type { PageCatalog } from '../../src/app/page-catalog';

export const PLATFORM_SOURCE: CatalogSource = { business: PUBLIC_BUSINESS, profile: registryProfile() };
export const PLATFORM_CATALOG = catalogFromSource(PLATFORM_SOURCE);
export const PLATFORM_KNOWN = knownItems(PLATFORM_CATALOG);
/** The platform catalog's port, carrying its source as the page's does. */
export const PLATFORM_PORT = catalogPort(PLATFORM_CATALOG, PLATFORM_SOURCE);

/** A page's catalog from a source, as the editor's page resolves its entry (`readPageCatalog`). */
export function pageCatalogOf(source: CatalogSource): PageCatalog {
  const catalog = catalogFromSource(source);
  return { source, catalog, port: catalogPort(catalog, source) };
}
