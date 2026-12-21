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
import { studioContext } from '../../src/domain/catalog/studio-context';
import { PUBLIC_BUSINESS } from '../../src/domain/catalog/platform-catalog';
import { registryProfile } from '../../src/domain/catalog/registry-profile';
import type { PageCatalog } from '../../src/app/page-catalog';

export const PLATFORM_SOURCE: CatalogSource = { business: PUBLIC_BUSINESS, profile: registryProfile() };
export const PLATFORM_CATALOG = catalogFromSource(PLATFORM_SOURCE);
/** The platform's studio context, carrying its source as the page's does. */
export const PLATFORM_STUDIO = studioContext(PLATFORM_CATALOG, PLATFORM_SOURCE);
/** @deprecated The same context; kept while tests move to PLATFORM_STUDIO. */
export const PLATFORM_KNOWN = PLATFORM_STUDIO;
/** @deprecated The same context; kept while tests move to PLATFORM_STUDIO. */
export const PLATFORM_PORT = PLATFORM_STUDIO;

/** A page's catalog from a source, as the editor's page resolves its entry (`readPageCatalog`). */
export function pageCatalogOf(source: CatalogSource): PageCatalog {
  const catalog = catalogFromSource(source);
  return { source, catalog, studioCtx: studioContext(catalog, source) };
}
