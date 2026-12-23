import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { equalDoors } from '../../domain/wardrobe/equal-doors';
import type { EditorState } from '../../../editing/application/projects/editor-scene';
import type { CommandEffects } from '../../../editing/application/commands/command-effects';

type Ports = {
  readonly studioCtx: StudioContext;
  getDesign(): EditorState;
  run(fn: () => void): void;
  effects: Pick<Required<CommandEffects>, 'report'>;
};

/** The hinged doors across a piece made equally wide, its partitions moved to where they meet (wardrobe/equal-doors.ts). */
export function createEqualDoorsCommands({ studioCtx, getDesign, run, effects }: Ports) {
  /** One undo step. False when they are equal already, or with the reason reported when they cannot be. */
  function makeDoorsEqual(): boolean {
    const made = equalDoors(studioCtx, getDesign()), problem = !made ? 'No two hinged doors stand side by side here.' : 'refused' in made ? made.refused : undefined;
    if (problem) effects.report(problem);
    if (!made || !('placed' in made)) return false;
    run(() => { Object.assign(getDesign(), made.placed); });
    return true;
  }
  return { makeDoorsEqual };
}
