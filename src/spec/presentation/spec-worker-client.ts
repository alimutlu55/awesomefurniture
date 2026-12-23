import type { EditorScene } from '../../editing/application/projects/editor-scene';
import type { CatalogOrigin } from '../../catalogue/domain/studio-context';
import { backgroundThread } from '../../kit/presentation/background-thread';
import { buildFromSpec, type SpecBuild } from '../application/build-from-spec';
import type { SpecOffer } from '../application/spec-offer';
import type { DesignSpec } from '../domain/design-spec';

export interface SpecJob { readonly spec: DesignSpec; readonly onto?: EditorScene; readonly source?: string }

/** Builds a design spec in the background, each spec once per offer: asking again for a spec already built (or being built)
 * under the same offer answers from memory, so the welcome can build ahead while a person is still choosing. Without a
 * thread (tests, old browsers) it builds in place, a moment later.
 * `offer`: the page's offer, for a build in place; the thread resolves its own catalog from the offer's source. `onto`: the
 * design shown, which the spec is built onto (a ready-made set added to it), saved under `source`; such a build is not
 * kept, as the design changes between builds. */
export type BuildInBackground = (spec: DesignSpec, offer: SpecOffer, onto?: EditorScene, source?: string) => Promise<SpecBuild | null>;

export function createBackgroundBuilder(makeThread: () => Worker): BuildInBackground {
  // One offer per studio context (createSpecOffer): a build is kept under the offer it was made for.
  let built = new WeakMap<SpecOffer, Map<string, Promise<SpecBuild | null>>>();
  const thread = backgroundThread<CatalogOrigin, SpecJob, SpecBuild>(makeThread, () => { built = new WeakMap(); });
  return (spec, offer, onto, source = 'welcome') => {
    const kept = built.get(offer) ?? new Map<string, Promise<SpecBuild | null>>();
    built.set(offer, kept);
    const key = JSON.stringify(spec), known = onto ? undefined : kept.get(key);
    if (known) return known;
    const inPlace = () => new Promise<SpecBuild | null>(resolve => setTimeout(() => {
      try { resolve(buildFromSpec(spec, source, { offer, ...(onto ? { onto } : {}) })); } catch { resolve(null); }
    }, 30));
    // A design the thread cannot be sent (it holds something that does not copy) is built here instead.
    const result = thread.ask(offer.studioCtx.source, { spec, ...(onto ? { onto, source } : {}) })?.catch(inPlace) ?? inPlace();
    if (onto) return result;
    kept.set(key, result);
    // A few recent builds are kept: a person going back and forth between choices is answered at once.
    if (kept.size > 12) kept.delete(kept.keys().next().value!);
    return result;
  };
}
