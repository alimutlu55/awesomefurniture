import type { CatalogSource } from '../../setup/domain/catalog-source';
import type { PlannerConfig, PlannerProposal } from '../../furniture/domain/planner/planner-types';

/** Plans Auto design's layouts in a Web Worker (planner-worker.ts), one worker for the page. `planInBackground`
 * returns null where workers are not available (tests, very old browsers): the caller then plans in place. A
 * failed plan resolves to null as well. */
let worker: Worker | null | undefined, startedWith: CatalogSource | undefined;
let nextId = 0;
const pending = new Map<number, (result: PlannerProposal[] | null) => void>();

function start(catalog: CatalogSource | undefined): Worker | null {
  if (worker !== undefined && startedWith === catalog) return worker;
  // A worker resolves its own catalog from the source it is started with: another source starts another worker.
  worker?.terminate();
  worker = undefined;
  startedWith = catalog;
  if (!catalog) return null;
  try {
    worker = typeof Worker === 'function' ? new Worker(new URL('./planner-worker.ts', import.meta.url), { type: 'module' }) : null;
    worker?.postMessage({ catalog });
  } catch {
    worker?.terminate();
    worker = null;
  }
  if (worker) {
    worker.onmessage = (e: MessageEvent<{ id: number; result: PlannerProposal[] | null }>) => {
      pending.get(e.data.id)?.(e.data.result);
      pending.delete(e.data.id);
    };
    // A worker that cannot run: every waiting plan, and every later one, is planned in place.
    worker.onerror = () => {
      worker = null;
      pending.forEach(resolve => resolve(null));
      pending.clear();
    };
  }
  return worker;
}

/** `catalog`: the source of the page's catalog (`StudioContext.source`), which the worker resolves its own from. */
export function planInBackground(cfg: PlannerConfig, catalog: CatalogSource | undefined): Promise<PlannerProposal[] | null> | null {
  const w = start(catalog);
  if (!w) return null;
  const id = ++nextId;
  return new Promise(resolve => {
    pending.set(id, resolve);
    w.postMessage({ id, cfg });
  });
}
