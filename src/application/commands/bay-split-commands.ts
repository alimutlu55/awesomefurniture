import type { EditorState } from '../projects/editor-scene';
import type { CommandEffects } from './command-effects';
import { planBaySplit } from '../../domain/geometry/wardrobe-rules/bay-split';
import { setCableHoles } from '../../domain/wardrobe/cable-hole';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

type BaySplitEffects = Required<Pick<CommandEffects, 'checkpoint' | 'changed' | 'report' | 'requestUndo'>>;

/** The split of the selected bay (domain/geometry/wardrobe-rules/bay-split.ts) as one undo step. */
export function createBaySplitCommands({ studioCtx, getDesign, effects }: { readonly studioCtx: StudioContext; getDesign: () => EditorState; effects: BaySplitEffects }) {
  requireStudioCtx(studioCtx, 'createBaySplitCommands');
  /** Splits the selected bay, keeping its layout on both sides; reports why when it cannot. */
  function splitBay(): boolean {
    const design = getDesign(), plan = planBaySplit(studioCtx, design, design.sel);
    if ('reason' in plan) { effects.report(plan.reason); return false; }
    effects.checkpoint();
    Object.assign(design, plan.design, { item: -1, divider: -1, space: null });
    setCableHoles(design, plan.design.cableHoles);
    effects.changed();
    return true;
  }
  return { splitBay };
}
