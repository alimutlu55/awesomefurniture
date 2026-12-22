import type { StudioContext } from '../../domain/catalog/studio-context';
import { RUNNER_ENTRY } from '../../domain/hardware/hardware-registry';
import { offeredRunners, runnerProduct } from '../../domain/hardware/piece-runner';
import { withHardwareVariant } from '../../domain/hardware/piece-variants';
import { hasDrawers } from '../../domain/make/board-values';
import { runnerRefusal } from '../../domain/make/runner-fit';
import type { EditorState } from '../projects/editor-scene';
import type { CommandEffects } from './command-effects';

type Ports = {
  readonly studioCtx: StudioContext;
  getDesign(): EditorState;
  run(fn: () => void): void;
  effects: Pick<Required<CommandEffects>, 'report'>;
};

/** The runner a piece's drawers run on, chosen among those the business offers. */
export function createDrawerRunnerCommands({ studioCtx, getDesign, run, effects }: Ports) {
  /** Puts every drawer of the piece on runner `id`, as one undo step. False when they run on it already, or with the reason
   * reported when the piece cannot take it. */
  function setDrawerRunner(id: string): boolean {
    const design = getDesign(), refuse = (why: string) => { effects.report(why); return false; };
    if (!hasDrawers(design)) return refuse('This piece has no drawers.');
    if (!offeredRunners(studioCtx).some(runner => runner.key === id)) return refuse('That drawer runner is not offered.');
    if (runnerProduct(studioCtx, design).key === id) return false;
    const refused = runnerRefusal(studioCtx, design, id);
    if (refused) return refuse(refused);
    run(() => { getDesign().construction = withHardwareVariant(studioCtx, getDesign(), RUNNER_ENTRY.key, id).construction!; });
    return true;
  }
  return { setDrawerRunner };
}
