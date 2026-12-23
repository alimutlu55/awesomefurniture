import type { EditorState } from '../../../editing/application/projects/editor-scene';
import { doorsReadAnew, frontsKept } from '../../domain/wardrobe/fronts-kept';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/** A change made with the doors staying as they are hung: a board put in, moved or taken out behind a door never cuts it,
 * adds one or takes one off, nor does a drawer a divider stood on or a new size or top of the piece (fronts-kept.ts). One rule round
 * every whole change of the piece, so no command has its own: round the edit, never a step of it, whose piece is half changed. */
export function createKeepFronts({ studioCtx, getDesign }: { readonly studioCtx: StudioContext; getDesign(): EditorState }) {
  requireStudioCtx(studioCtx, 'createKeepFronts');
  return function keepFronts<T>(mutate: () => T): T {
    const design = getDesign(), { dividers, secs, fronts, wt } = design;
    const before = { ...design, dividers: structuredClone(dividers ?? []), secs: structuredClone(secs), fronts: structuredClone(fronts), wt: [...wt] };
    const result = mutate(), after = getDesign();
    const hung = after.doors !== 'none' || after.fronts?.leaves !== undefined;
    if (hung && doorsReadAnew(studioCtx, before, after)) after.fronts = frontsKept(studioCtx, before, after).fronts;
    return result;
  };
}
