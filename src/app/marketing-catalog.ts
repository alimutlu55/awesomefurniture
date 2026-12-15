import { activeCatalog, installCatalog, installedCatalogSource } from '../domain/catalog/active-catalog';
import { catalogPort, type CatalogPort } from '../domain/catalog/catalog-port';
import { readBusinessCatalogSource } from './business-entry';

/**
 * Installs the page's `#fd-business` catalog on demand for interactive marketing widgets (B86), keeping the full
 * profile parser and domain registries out of the initial marketing bundle (and never importing `build-from-spec`).
 */
export function loadMarketingCatalog(doc: Pick<Document, 'getElementById'>): CatalogPort {
  if (installedCatalogSource() === undefined) {
    installCatalog(readBusinessCatalogSource(doc));
  }
  return catalogPort(activeCatalog());
}
