import type { StudioContext } from '../../domain/catalog/studio-context';
import { offeredRunners, runnerProduct } from '../../domain/hardware/piece-runner';
import { hasDrawers } from '../../domain/make/board-values';
import { boxesChangedSaid, moveToRunner } from '../../domain/make/runner-fit';
import type { EditorState } from '../projects/editor-scene';
import type { CommandEffects } from './command-effects';

type Ports = {
  readonly studioCtx: StudioContext;
  getDesign(): EditorState;
  run(fn: () => void): void;
  effects: Pick<Required<CommandEffects>, 'report' | 'announce'>;
};

/** The runner a piece's drawers run on, chosen among those the business offers. */
export function createDrawerRunnerCommands({ studioCtx, getDesign, run, effects }: Ports) {
  /** Puts every drawer of the piece on runner `id`, as one undo step, with the boxes it carries where theirs are too thick or
   * too thin for it, said in one line. False when they run on it already, or with the reason
   * reported when the piece cannot take it. */
  function setDrawerRunner(id: string): boolean {
    const design = getDesign(), refuse = (why: string) => { effects.report(why); return false; };
    if (!hasDrawers(design)) return refuse('This piece has no drawers.');
    if (!offeredRunners(studioCtx).some(runner => runner.key === id)) return refuse('That drawer runner is not offered.');
    if (runnerProduct(studioCtx, design).key === id) return false;
    const move = moveToRunner(studioCtx, design, id);
    if (move.ok === false) return refuse(move.why);
    const said = boxesChangedSaid(studioCtx, design, move.design), { construction, materials } = move.design;
    run(() => { Object.assign(getDesign(), { construction }, materials ? { materials } : {}); });
    if (said) effects.announce(said);
    return true;
  }
  return { setDrawerRunner };
}
