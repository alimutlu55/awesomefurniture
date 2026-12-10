import { activeCatalog, installCatalog, type CatalogSource } from '../../domain/catalog/active-catalog';
import { buildFromSpec } from '../../application/spec/build-from-spec';
import { catalogPort } from '../../domain/catalog/catalog-port';
import { furnitureOffer } from '../../domain/furniture/furniture-offer';
import type { DesignSpec } from '../../domain/spec/design-spec';

/** Builds a design from its spec off the page's thread: Auto design plans each wardrobe here, so the welcome's
 * build never freezes the page. The same builder an agent's spec uses. */
const scope = globalThis as unknown as { onmessage: ((e: MessageEvent<{ catalog: CatalogSource } | { id: number; spec: DesignSpec }>) => void) | null; postMessage(message: unknown): void };
let ready = false;
scope.onmessage = e => {
  if ('catalog' in e.data) {
    installCatalog(e.data.catalog);
    ready = true;
    return;
  }
  if (!ready) {
    scope.postMessage({ id: e.data.id, result: null });
    return;
  }
  const { id, spec } = e.data;
  try {
    const catalog = activeCatalog(), materials = catalog.collections.get('materials').offered.map(entry => entry.item);
    scope.postMessage({ id, result: buildFromSpec(spec, 'welcome', { materials, offer: furnitureOffer(catalogPort(catalog)) }) });
  } catch {
    scope.postMessage({ id, result: null });
  }
};
