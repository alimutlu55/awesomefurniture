import { createChanges, type Changes } from '../../src/editing/application/changes';
import type { EditorModel } from '../../src/editing/application/projects/editor-model';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createSelection, type Selection, type SelectionChange } from '../../src/editing/application/selection';

type Pieces = Parameters<typeof createSelection>[0];
const noPiece = { id: 0, state: { n: 1, secs: [[]] }, chosen: nothingChosen() } as unknown as EditorCabinet;
const nowhere: Pieces = { scene: { wardrobes: [noPiece], activeWardrobe: 0 } as unknown as EditorScene, activeCabinet: () => noPiece, select: () => false };

/** The selection of a test's editor, with `given` selected; `model` is as much of the editor's model as the test has. */
export function selectionOf(model: Pick<EditorModel, 'scene' | 'activeCabinet'> & Partial<Pick<EditorModel, 'select'>> = nowhere,
  given: SelectionChange = {}, changes: Changes = createChanges()): Selection {
  const selection = createSelection({ select: nowhere.select, get scene() { return model.scene; }, activeCabinet: () => model.activeCabinet(), ...model.select && { select: model.select } }, changes, { inRoom: () => true, built: () => true });
  selection.change(given);
  return selection;
}
