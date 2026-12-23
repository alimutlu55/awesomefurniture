import type { EditorState } from '../../../editing/application/projects/editor-scene';
import type { CommandEffects } from '../../../editing/application/commands/command-effects';
import { openFloorsOf, setOpenFloors, withOpenFloors } from '../../domain/wardrobe/open-floor';
import { openFloorProblem } from '../../domain/wardrobe/open-floor-rules';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

type BayFloorEffects = Required<Pick<CommandEffects, 'checkpoint' | 'changed' | 'refused'>>;

/** The chosen bay's floor board: there, or left out so the bay is open to the room's floor (open-floor.ts). One undo step;
 * what cannot be open is refused with the reason (open-floor-rules.ts). */
export function createBayFloorCommands({ studioCtx, getDesign, effects }: { readonly studioCtx: StudioContext; getDesign: () => EditorState; effects: BayFloorEffects }) {
  requireStudioCtx(studioCtx, 'createBayFloorCommands');
  /** Opens bay `bay` to the floor, or gives it its floor board back. */
  function setBayFloor(bay: number, open: boolean): boolean {
    const design = getDesign(), was = openFloorsOf(design);
    if (bay < 0 || bay >= design.n || was.has(bay) === open) return false;
    const problem = open ? openFloorProblem(studioCtx, design, bay) : undefined;
    if (problem) { effects.refused(`Section ${bay + 1} cannot be open to the floor: ${problem}.`); return false; }
    effects.checkpoint();
    design.proposal = null;
    setOpenFloors(design, withOpenFloors(design, open ? [...was, bay] : [...was].filter(i => i !== bay)).openFloors);
    effects.changed();
    return true;
  }
  return { setBayFloor };
}
