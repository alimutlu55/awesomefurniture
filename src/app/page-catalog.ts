import { catalogFromSource, type CatalogSource } from '../domain/catalog/catalog-source';
import { studioContext, type StudioContext } from '../domain/catalog/studio-context';
import type { Catalog } from '../domain/catalog/resolve-catalog';
import { readBusinessCatalogSource } from './business-entry';

/** The page's catalog: resolved once, where the page starts, from its `#fd-business` entry (B86), and handed to what the
 * page starts (the editor, the agent API, the session, the workers through `studioCtx.source`). */
export interface PageCatalog {
  readonly source: CatalogSource;
  readonly catalog: Catalog;
  /** What presentation reads of it; it carries `source` for the workers. */
  readonly studioCtx: StudioContext;
}

/** Resolves the page's entry. Throws "This page has no studio entry." without one, and names each problem of a profile
 * that does not resolve: the start-up error page shows the message (B87). */
export function readPageCatalog(doc: Pick<Document, 'getElementById'>): PageCatalog {
  const source = readBusinessCatalogSource(doc), catalog = catalogFromSource(source);
  return Object.freeze({ source, catalog, studioCtx: studioContext(catalog, source) });
}
