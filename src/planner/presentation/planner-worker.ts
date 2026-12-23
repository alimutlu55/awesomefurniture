import { catalogFromSource, type CatalogSource } from '../../setup/domain/catalog-source';
import { studioContext, type StudioContext } from '../../catalogue/domain/studio-context';
import { generateDesignedLayouts } from '../domain/wardrobe-composer';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import type { PlannerConfig } from '../../furniture/domain/planner/planner-types';

/** Auto design's layouts, computed off the page's thread: the editor stays responsive while they are planned.
 * The same planner as on the page, configured as the page configures it before planning. */
const scope = globalThis as unknown as { onmessage: ((e: MessageEvent<{ catalog: CatalogSource } | { id: number; cfg: PlannerConfig }>) => void) | null; postMessage(message: unknown): void };
// The items of the catalog this worker resolved from the page's source (its first message).
let known: StudioContext | undefined;
scope.onmessage = e => {
  if ('catalog' in e.data) {
    known = studioContext(catalogFromSource(e.data.catalog));
    return;
  }
  if (!known) {
    scope.postMessage({ id: e.data.id, result: null });
    return;
  }
  const { id, cfg } = e.data;
  try {
    WardrobePlanner.configure(cfg);
    scope.postMessage({ id, result: generateDesignedLayouts(known, cfg) });
  } catch {
    scope.postMessage({ id, result: null });
  }
};
