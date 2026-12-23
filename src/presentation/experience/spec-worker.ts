import { catalogFromSource, type CatalogSource } from '../../domain/catalog/catalog-source';
import { buildFromSpec } from '../../application/spec/build-from-spec';
import { specOffer } from '../../application/spec/spec-offer';
import type { Catalog } from '../../domain/catalog/resolve-catalog';
import type { DesignSpec } from '../../domain/spec/design-spec';
import type { EditorScene } from '../../application/projects/editor-scene';

/** Builds a design from its spec off the page's thread: Auto design plans each wardrobe here, so the welcome's
 * build, and a ready-made set added to the design shown (`onto`), never freeze the page. The same builder an agent's
 * spec uses, with the catalog this worker resolved from the page's source (its first message). */
const scope = globalThis as unknown as { onmessage: ((e: MessageEvent<{ catalog: CatalogSource } | { id: number; spec: DesignSpec; onto?: EditorScene; source?: string }>) => void) | null; postMessage(message: unknown): void };
let catalog: Catalog | undefined;
scope.onmessage = e => {
  if ('catalog' in e.data) {
    catalog = catalogFromSource(e.data.catalog);
    return;
  }
  if (!catalog) {
    scope.postMessage({ id: e.data.id, result: null });
    return;
  }
  const { id, spec, onto, source } = e.data;
  try {
    scope.postMessage({ id, result: buildFromSpec(spec, source ?? 'welcome', { offer: specOffer(catalog), ...(onto ? { onto } : {}) }) });
  } catch {
    scope.postMessage({ id, result: null });
  }
};
