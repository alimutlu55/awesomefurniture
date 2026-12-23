import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createSceneHistory } from '../../src/editing/application/history/scene-history';
import { checkSpec } from '../../src/assistants/app/agent-api';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { type Misfit, createMisfit } from '../../src/build/application/projects/misfit';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { specOffer } from '../../src/spec/application/spec-offer';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createFitNotices } from '../../src/editor/presentation/fit-notices';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
const { openedNotice } = createFitNotices({ studioCtx: PLATFORM_STUDIO });
const { newMisfit } = createMisfit({ studioCtx: PLATFORM_STUDIO });
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/**
 * The editor's gate (build/application/projects/misfit.ts): an edit that leaves a piece whose fronts cannot open or shut, or
 * whose parts stand in each other, is put back with the reason, whatever made it. A drinks cabinet 60 cm high is one: its
 * glass doors are left 14 cm tall, and their two hinges need the same place.
 */
const platform = studioContext(platformCatalog());
const sceneOf = (preset: string, change: object = {}): EditorScene => ({ wardrobes: [{ id: 1, name: 'Drinks cabinet 1', x: 0, y: 0, z: 0, angle: 0,
  state: { ...createEditorState(platform, preset), ...change }, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 }) as EditorScene;
function editor(scene: EditorScene) {
  const model = createEditorModel(platform, scene), refused: Misfit[] = [], edits: number[] = [];
  const { history, opened } = createEditorEdits(PLATFORM_STUDIO, model, { first: n => { edits.push(n); }, refused: m => { refused.push(m); } });
  const commands = createSceneCommands(() => model.scene, { studioCtx: platform, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint });
  return { model, history, opened, commands, refused, edits, state: () => model.scene.wardrobes[0]!.state };
}
const settled = () => new Promise<void>(done => { setImmediate(done); });

test('a size that leaves a piece unable to work is put back, with the reason and no undo step', async () => {
  const e = editor(sceneOf('drinks-cabinet')), height = e.state().h;
  e.commands.setCabinetSize('h', 60);
  await settled();
  assert.equal(e.state().h, height);
  assert.equal(e.history.undoCount, 0);
  assert.equal(e.refused.length, 1);
  assert.match(e.refused[0]!.what, /hinge/);
  assert.deepEqual(e.edits, [], 'and it does not count as an edit');
  // The next edit goes through, as one undo step.
  e.commands.setCabinetSize('w', 110);
  await settled();
  assert.deepEqual([e.state().w, e.history.undoCount, e.refused.length, e.edits.length], [110, 1, 1, 1]);
  e.history.undo();
  assert.equal(e.state().w, 100);
});

test('what could be redone before an edit that is not kept can still be redone', async () => {
  const e = editor(sceneOf('drinks-cabinet'));
  e.commands.setCabinetSize('w', 110);
  await settled();
  e.history.undo();
  e.commands.setCabinetSize('h', 60);
  await settled();
  assert.deepEqual([e.refused.length, e.history.undoCount, e.history.redoCount], [1, 0, 1]);
  e.history.redo();
  assert.equal(e.state().w, 110);
  // The oldest step past the limit comes back too.
  let at = 0;
  const short = createSceneHistory(() => String(at), s => { at = Number(s); }, 2);
  for (at = 0; at < 3; at++) short.checkpoint();
  short.discardCheckpoint();
  assert.equal(short.undoCount, 2);
  short.undo(); short.undo();
  assert.equal(at, 0);
});

test('a dragged size is held to it too: the gesture checkpoints when it is let go', async () => {
  const e = editor(sceneOf('drinks-cabinet')), before = e.model.snapshot(), height = e.state().h;
  createSceneCommands(() => e.model.scene, { studioCtx: platform }).setCabinetSize('h', 60);
  assert.equal(e.state().h, 60, 'shown while it is dragged');
  e.history.checkpoint(before);
  await settled();
  assert.deepEqual([e.state().h, e.history.undoCount, e.refused.length], [height, 0, 1]);
});

test('a design saved before the proof opens with what it has, is told so, and can be changed', async () => {
  const old = sceneOf('drinks-cabinet', { h: 60 });
  assert.match(openedNotice(structuredClone(old))!, /Drinks cabinet 1 does not work as it is built: .*hinge/);
  assert.equal(openedNotice(sceneOf('drinks-cabinet')), undefined);
  const e = editor(old);
  e.commands.setCabinetSize('w', 110);
  await settled();
  assert.deepEqual([e.state().w, e.refused.length, e.history.undoCount], [110, 0, 1], 'its old fault is not the edit\'s');
  // A whole design opened over another is not an edit.
  const other = editor(sceneOf('drinks-cabinet'));
  other.history.checkpoint();
  other.model.restore(JSON.stringify(old));
  other.opened();
  await settled();
  assert.deepEqual([other.state().h, other.refused.length], [60, 0]);
});

test('only a piece that was added or changed is looked at', () => {
  const old = sceneOf('drinks-cabinet', { h: 60 }), looked = structuredClone(old);
  looked.wardrobes[0]!.chosen = { ...nothingChosen(), item: 0 };
  looked.wardrobes[0]!.x = 40;
  assert.equal(newMisfit(old, looked), null);
  assert.ok(newMisfit(sceneOf('drinks-cabinet'), old));
});

test('an agent\'s design with a piece that cannot work is refused with the reason, and the same one at a sound size is built', () => {
  const offer = specOffer(platformCatalog());
  const build = (height: number) => buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, storage: [{ piece: 'drinks-cabinet', height }] }), 'x', { offer });
  const wrong = build(60);
  assert.equal(wrong.ok, false);
  assert.match((wrong as { problems: { message: string }[] }).problems[0]!.message, /would not work that way: .*hinge/);
  assert.equal(build(110).ok, true);
});

test('a link someone was given opens with a piece that does not work, and the editor says so; an agent\'s new design does not', () => {
  const spec = { specVersion: 1, storage: [{ piece: 'sideboard', width: 50, height: 60 }] };
  assert.equal(checkSpec(PLATFORM_STUDIO, spec).result.ok, false);
  const opened = checkSpec(PLATFORM_STUDIO, spec, { opening: true });
  assert.ok(opened.result.ok && opened.project);
  assert.match(openedNotice(projectToScene(opened.project)!)!, /does not work as it is built: door opens only/);
});

test('a unit moved so that it covers another\'s front is held to what that one can still open', () => {
  const state = (preset: string, w: number) => ({ ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'base', preset), w });
  const cargo = state('cargo', 60), drawers = state('drawers', 60);
  const scene = (z: number) => ({ wardrobes: [{ id: 1, name: 'Cargo 1', x: 30, y: 0, z: 0, angle: 0, state: cargo, chosen: nothingChosen() }, { id: 2, name: 'Drawers 1', x: 5 - drawers.d / 2, y: 0, z, angle: 90, state: drawers, chosen: nothingChosen() }],
    activeWardrobe: 2, nextWardrobeId: 3 }) as EditorScene;
  const apart = scene(500), met = scene(cargo.d / 2 + 30 + 5);
  assert.equal(newMisfit(null, apart), null);
  const misfit = newMisfit(apart, met)!;
  assert.equal(misfit.piece.name, 'Cargo 1');
  assert.match(misfit.what, /opens only/);
  assert.equal(newMisfit(met, apart), null, 'and moving it away again is fine');
});

test('what was not kept is said at every screen size, over an open Size panel too', () => {
  const css = (file: string) => readFileSync('src/editor/presentation/' + file, 'utf8'), shell = css('editor-shell.js'), runtime = css('editor-runtime.ts');
  assert.match(shell, /notice\?\.say\(message, hold\)/, 'one way for every message (edit-notice.test.ts)');
  assert.match(css('mobile.css').split('@media')[0]!, /\.edit-notice\{position:absolute/, 'styled outside the phone rules');
  assert.doesNotMatch(css('focused-editing.css'), /edit-notice/, 'and not hidden while a size is set');
  for (const said of ['editRefused(misfit)', 'notice']) assert.ok(new RegExp('shell\\.toast\\(' + said.replace(/[()]/g, '\\$&') + '(, undefined, \\d+)?\\)').test(runtime), said);
});
