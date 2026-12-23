import { createMisfit } from '../../src/build/application/projects/misfit';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
import type { EditorCabinet, EditorScene } from '../../src/editing/application/projects/editor-scene';
import { startingScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorModel } from '../../src/ideas/application/projects/session-start.js';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { PLATFORM_STUDIO as studioCtx } from './platform-catalog';

const { roomUnder } = createMisfit({ studioCtx });

/** A kitchen with the editor's own history over it: every edit passes the gate, as in the app. `widths`: its cabinets, side by
 * side, each a `unit`. No room round them. */
export function kitchenEditor(widths: readonly number[], unit = 'base') {
  const scene: EditorScene = { ...startingScene(), wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  delete scene.studio;
  const first = createSceneCommands(() => scene, { studioCtx });
  for (const [k, w] of widths.entries()) {
    const cabinet = first.addKitchenUnit(unit, { beside: k > 0 })!, before = scene.wardrobes[k - 1];
    first.setCabinetSize('w', w, false, cabinet);
    Object.assign(cabinet, { x: before ? before.x + (before.state.w + w) / 2 : 0 });
  }
  const model = createEditorModel(studioCtx, scene), refused: string[] = [], said: string[] = [];
  const { history } = createEditorEdits(studioCtx, model, { refused: misfit => { refused.push(misfit.what); }, followed: words => { said.push(...words); } });
  const effects = { checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint, report: (message: string) => { said.push(message); } };
  const commands = createSceneCommands(() => model.scene, { studioCtx, roomUnder, ...effects });
  const pieces = (key: EditorCabinet['state']['unit']) => model.scene.wardrobes.filter(piece => piece.state.unit === key);
  return { model, commands, refused, said, pieces, undo: () => history.undo(),
    /** The commands of one cabinet: its drawers, its doors. */
    of: (cabinet: () => EditorCabinet) => createDesignCommands(studioCtx, cabinet, effects, { fittings: undefined, items: studioCtx, limits: studioCtx.limits }),
    /** One edit, then what the editor does once it is done. */
    async edit(change: () => unknown) { change(); await new Promise<void>(done => { setImmediate(done); }); },
    /** One edit of what is in a cabinet. */
    inside(cabinet: () => EditorCabinet, change: (state: EditorCabinet['state']) => void) { return this.edit(() => { history.checkpoint(model.snapshot()); change(cabinet().state); }); } };
}
