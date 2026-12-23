import { createDesignEdits } from '../../src/editing/application/history/design-edits';
import type { EditorModel } from '../../src/editing/application/projects/editor-model';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createRedraws } from '../../src/editing/application/redraws';

/** The design alone, without what is chosen in it. */
const designOf = ({ wardrobes, activeWardrobe: _, ...room }: EditorScene) => JSON.stringify([room, wardrobes.map(({ chosen: _chosen, ...piece }) => piece)]);

/** The way in for every edit of a test's editor, held to no rule: its history and its two signals. `steps` holds the design
 * before each step to undo, and `told` who heard: 'changed', 'drawn', or 'room drawn' where only the room is. */
export function editsOf(model: Pick<EditorModel, 'scene' | 'snapshot' | 'restore'>) {
  const { history, changes } = createDesignEdits(model, { sameDesign: (before, after) => designOf(before) === designOf(after), follow: () => ({ changed: false, said: [] }) });
  const redraws = createRedraws(), steps: string[] = [], told: string[] = [], { checkpoint } = history;
  history.checkpoint = (before = model.snapshot()) => { steps.push(before); checkpoint(before); };
  changes.listen(() => { told.push('changed'); });
  redraws.listen(only => { told.push(only === 'room' ? 'room drawn' : 'drawn'); });
  return { history, changes, redraws, steps, told };
}
