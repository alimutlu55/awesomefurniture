import { installCatalog, type CatalogSource } from '../../domain/catalog/active-catalog';
import { buildFromSpec, specOffer } from '../../application/spec/build-from-spec';
import type { Catalog } from '../../domain/catalog/resolve-catalog';
import type { DesignSpec } from '../../domain/spec/design-spec';

/** Builds a design from its spec off the page's thread: Auto design plans each wardrobe here, so the welcome's
 * build never freezes the page. The same builder an agent's spec uses, with the catalog this worker installed. */
const scope = globalThis as unknown as { onmessage: ((e: MessageEvent<{ catalog: CatalogSource } | { id: number; spec: DesignSpec }>) => void) | null; postMessage(message: unknown): void };
let catalog: Catalog | undefined;
scope.onmessage = e => {
  if ('catalog' in e.data) {
    catalog = installCatalog(e.data.catalog);
    return;
  }
  if (!catalog) {
    scope.postMessage({ id: e.data.id, result: null });
    return;
  }
  const { id, spec } = e.data;
  try {
    scope.postMessage({ id, result: buildFromSpec(spec, 'welcome', { offer: specOffer(catalog) }) });
  } catch {
    scope.postMessage({ id, result: null });
  }
};
