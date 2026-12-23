import type { EditorState } from '../../../editing/application/projects/editor-scene';
import type { CommandEffects } from '../../../editing/application/commands/command-effects';
import { loweredFittings, pullDownRail } from '../../domain/geometry/wardrobe-rules/lowered-fitting';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

interface Ports {
  readonly studioCtx: StudioContext;
  getDesign(): EditorState;
  run(fn: () => void): void;
  readonly effects: Required<Pick<CommandEffects, 'refused'>>;
}

/** What brings a fitting that is too high within the person's reach (geometry/wardrobe-rules/lowered-fitting.ts): the Comfort
 * check's buttons and an agent's steps. Each is one undo step, or is refused with the reason and changes nothing. */
export function createComfortCommands({ studioCtx, getDesign, run, effects }: Ports) {
  requireStudioCtx(studioCtx, 'createComfortCommands');
  function take(next: EditorDesign | null, bay: number, reason: string): boolean {
    if (!next) { effects.refused(reason); return false; }
    run(() => {
      const design = getDesign();
      design.secs[bay] = next.secs[bay]! as EditorState['secs'][number];
      design.dividers = next.dividers as EditorState['dividers'];
      design.profile = next.profile;
    });
    return true;
  }
  return {
    /** Fittings `items` of bay `bay` down until their tops are `top` cm over the inside floor or under it: a pull-out to the
     * highest place there, or in the place of what is under it; a rail with its garments; an oven or a microwave with what it
     * stands on, the drawers under it lower. */
    lowerFittings: (bay: number, items: readonly number[], top: number): boolean =>
      take(loweredFittings(studioCtx, getDesign(), bay, items, top), bay, `It stays: its top is at ${top} cm or lower already, or section ${bay + 1} has no place for it there.`),
    /** The rail of a fitting changed for one that pulls down to within `reach` cm of the piece's foot, in the same place. */
    toPullDownRail: (bay: number, item: number, reach: number): boolean =>
      take(pullDownRail(studioCtx, getDesign(), bay, item, reach), bay, 'A pull-down rail does not fit there, is not offered here, or its handle is still out of reach.'),
  };
}
