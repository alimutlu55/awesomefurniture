import type { CatalogSource } from '../../domain/catalog/catalog-source';
import type { DesignSpec } from '../../domain/spec/design-spec';
import type { EditorScene } from '../../application/projects/editor-scene';
import { buildFromSpec, type SpecBuild } from '../../application/spec/build-from-spec';
import type { SpecOffer } from '../../application/spec/spec-offer';

/** Builds design specs in a Web Worker (spec-worker.ts), one worker for the page, each spec once per offer: asking
 * again for a spec already built (or being built) under the same offer answers from memory, so the welcome can build
 * ahead while a person is still choosing. Without workers (tests, old browsers) it builds in place, a moment later. */
let worker: Worker | null | undefined, startedWith: CatalogSource | undefined, nextId = 0;
const pending = new Map<number, (result: SpecBuild | null) => void>();
// One offer per studio context (createSpecOffer): a build is kept under the offer it was made for.
let built = new WeakMap<SpecOffer, Map<string, Promise<SpecBuild | null>>>();

function start(catalog: CatalogSource | undefined): Worker | null {
  if (worker !== undefined && startedWith === catalog) return worker;
  // A worker resolves its own catalog from the source it is started with: another source starts another worker.
  worker?.terminate();
  worker = null;
  startedWith = catalog;
  if (!catalog) return null;
  try {
    worker = typeof Worker === 'function' ? new Worker(new URL('./spec-worker.ts', import.meta.url), { type: 'module' }) : null;
    worker?.postMessage({ catalog });
  } catch {
    worker?.terminate();
    worker = null;
  }
  if (worker) {
    worker.onmessage = (e: MessageEvent<{ id: number; result: SpecBuild | null }>) => { pending.get(e.data.id)?.(e.data.result); pending.delete(e.data.id); };
    worker.onerror = () => { worker = null; pending.forEach(resolve => resolve(null)); pending.clear(); built = new WeakMap(); };
  }
  return worker;
}

/** `offer`: the page's offer, for a build in place; the worker resolves its own catalog from the offer's source. `onto`: the
 * design shown, which the spec is built onto (a ready-made set added to it), saved under `source`; such a build is not
 * kept, as the design changes between builds. */
export function buildInBackground(spec: DesignSpec, offer: SpecOffer, onto?: EditorScene, source = 'welcome'): Promise<SpecBuild | null> {
  const kept = built.get(offer) ?? new Map<string, Promise<SpecBuild | null>>();
  built.set(offer, kept);
  const key = JSON.stringify(spec), known = onto ? undefined : kept.get(key);
  if (known) return known;
  const w = start(offer.studioCtx.source), message = { spec, ...(onto ? { onto, source } : {}) };
  const inPlace = () => new Promise<SpecBuild | null>(resolve => setTimeout(() => {
    try { resolve(buildFromSpec(spec, source, { offer, ...(onto ? { onto } : {}) })); } catch { resolve(null); }
  }, 30));
  const result = w
    ? new Promise<SpecBuild | null>(resolve => {
      const id = ++nextId;
      pending.set(id, resolve);
      // A design the worker cannot be sent (it holds something that does not copy) is built here instead.
      try { w.postMessage({ id, ...message }); } catch { pending.delete(id); void inPlace().then(resolve); }
    })
    : inPlace();
  if (onto) return result;
  kept.set(key, result);
  // A few recent builds are kept: a person going back and forth between choices is answered at once.
  if (kept.size > 12) kept.delete(kept.keys().next().value!);
  return result;
}
