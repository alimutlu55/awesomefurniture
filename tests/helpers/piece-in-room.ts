// The editor's scene, commands and history with one piece in a plain room, as the filler strip and wall fit tests use it.
import assert from 'node:assert/strict';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start.js';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import type { Misfit } from '../../src/build/application/projects/misfit';
import { drawPlan } from '../../src/room/domain/studio-draw';
import type { Studio } from '../../src/design/domain/studio/studio';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
import { PLATFORM_STUDIO } from './platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

const S = PLATFORM_STUDIO;
export const r = (n: number) => Math.round(n * 1000) / 1000;
/** A room `wide` between its side walls' faces, middle at 0, its back wall's face at z 0, 240 cm high. */
export const room = (wide: number, high = 240): Studio => {
  const x = wide / 2 + 5, plan = drawPlan([{ x: -x, z: -5 }, { x, z: -5 }, { x, z: 395 }, { x: -x, z: 395 }], [], { thickness: 10, height: high }, () => null);
  assert.equal(plan.refused, undefined);
  return plan.studio;
};
export const wardrobe = (over: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(S), w: 210, h: 230, d: 60, n: 3, secs: [[], [], [], [], [], []], doors: 'hinged', ...over }) as EditorDesign;
/** The editor's scene, commands and history, with one piece in the room. */
export function editor(state: EditorDesign, studio: Studio, x = 0) {
  const scene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x, y: 0, z: 30, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2, studio } as EditorScene;
  const model = createEditorModel(S, scene), refused: Misfit[] = [], gone: string[] = [], said: string[] = [];
  const { history } = createEditorEdits(S, model, { refused: m => { refused.push(m); }, followed: said => { gone.push(...said); } });
  const commands = createSceneCommands(() => model.scene, { studioCtx: S, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint, report: m => said.push(m) });
  const piece = () => model.scene.wardrobes[0]!;
  return { model, history, commands, refused, gone, said, piece, strips: () => piece().state.wallStrips, edges: () => [r(piece().x - piece().state.w / 2), r(piece().x + piece().state.w / 2)] };
}
/** After an edit's own turn: the strips have followed their walls, and the undo step is whole. */
export const settled = () => new Promise<void>(done => { setImmediate(done); });
