import type { EditorState } from '../projects/editor-scene';
import { boardsChanged, frontsKept } from '../../domain/wardrobe/fronts-kept';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A change made with the doors staying as they are hung: a board put in, moved or taken out behind a door never cuts it,
 * adds one or takes one off (fronts-kept.ts). One rule round every change of boards, so no command has its own. */
export function createKeepFronts({ studioCtx, getDesign }: { readonly studioCtx: StudioContext; getDesign(): EditorState }) {
  requireStudioCtx(studioCtx, 'createKeepFronts');
  return function keepFronts<T>(mutate: () => T): T {
    const design = getDesign(), { dividers, secs, fronts } = design;
    const before = { ...design, dividers: structuredClone(dividers ?? []), secs: structuredClone(secs), fronts: structuredClone(fronts) };
    const result = mutate(), after = getDesign();
    const hung = after.doors !== 'none' || after.fronts?.leaves !== undefined;
    if (hung && boardsChanged(before, after)) after.fronts = frontsKept(studioCtx, before, after).fronts;
    return result;
  };
}
