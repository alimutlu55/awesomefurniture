import type { StudioContext } from '../catalogue/domain/studio-context';
import { readPageCatalog } from './page-catalog';

/**
 * Resolves the page's `#fd-business` catalog on demand for interactive marketing widgets (B86), keeping the full
 * profile parser and domain registries out of the initial marketing bundle (and never importing `build-from-spec`).
 * The caller keeps the port it is given (main.ts loads it once).
 */
export function loadMarketingCatalog(doc: Pick<Document, 'getElementById'>): StudioContext {
  return readPageCatalog(doc).studioCtx;
}
