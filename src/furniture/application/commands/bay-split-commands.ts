import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { ChosenInside } from '../../../editing/application/projects/editor-scene';
import type { CommandEffects } from '../../../editing/application/commands/command-effects';
import { planBayParts } from '../../domain/geometry/wardrobe-rules/bay-split';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

type BaySplitEffects = Required<Pick<CommandEffects, 'checkpoint' | 'changed' | 'report' | 'requestUndo'>>;

/** The split of the selected bay (furniture/domain/geometry/wardrobe-rules/bay-split.ts) as one undo step. */
export function createBaySplitCommands({ studioCtx, getDesign, chosen, choose, effects }: { readonly studioCtx: StudioContext; getDesign(): EditorDesign;
  chosen(): ChosenInside; choose(change: Partial<ChosenInside>): void; effects: BaySplitEffects }) {
  requireStudioCtx(studioCtx, 'createBaySplitCommands');
  /** Splits the selected bay in `parts` equal ones, each with its layout; reports why when it cannot. */
  function splitBay(parts = 2): boolean {
    const design = getDesign(), plan = planBayParts(studioCtx, design, chosen().bay, parts);
    if ('reason' in plan) { effects.report(plan.reason); return false; }
    effects.checkpoint();
    Object.assign(design, plan.design);
    choose({ item: -1, divider: -1, space: null });
    effects.changed();
    return true;
  }
  return { splitBay };
}
