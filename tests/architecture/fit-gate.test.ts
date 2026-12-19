import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorModel } from '../../src/application/projects/editor-model';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { createEditorState } from '../../src/application/projects/editor-state';
import { type Misfit, newMisfit } from '../../src/application/projects/misfit';
import { buildFromSpec, specOffer } from '../../src/application/spec/build-from-spec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';
import { openedNotice } from '../../src/presentation/editor/fit-notices';
import { createReportingHistory } from '../../src/presentation/editor/reporting-history';

/**
 * The editor's gate (application/projects/misfit.ts): an edit that leaves a piece whose fronts cannot open or shut, or
 * whose parts stand in each other, is put back with the reason, whatever made it. A drinks cabinet 60 cm high is one: its
 * glass doors are left 14 cm tall, and their two hinges need the same place.
 */
const platform = catalogPort(platformCatalog());
const sceneOf = (preset: string, change: object = {}): EditorScene => ({ wardrobes: [{ id: 1, name: 'Drinks cabinet 1', x: 0, y: 0, z: 0, angle: 0,
  state: { ...createEditorState(platform, preset), ...change } }], activeWardrobe: 1, nextWardrobeId: 2 }) as EditorScene;
function editor(scene: EditorScene) {
  const model = createEditorModel(platform, scene), refused: Misfit[] = [], edits: number[] = [];
  const { history, opened } = createReportingHistory(model, n => { edits.push(n); }, m => { refused.push(m); });
  const commands = createSceneCommands(() => model.scene, { catalog: platform, checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint });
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

test('a dragged size is held to it too: the gesture checkpoints when it is let go', async () => {
  const e = editor(sceneOf('drinks-cabinet')), before = e.model.snapshot(), height = e.state().h;
  createSceneCommands(() => e.model.scene, { catalog: platform }).setCabinetSize('h', 60);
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
  looked.wardrobes[0]!.state.open = true;
  looked.wardrobes[0]!.x = 40;
  assert.equal(newMisfit(old, looked), null);
  assert.ok(newMisfit(sceneOf('drinks-cabinet'), old));
});

test('an agent\'s design with a piece that cannot work is refused with the reason, and the same one at a sound size is built', () => {
  const offer = specOffer(platformCatalog());
  const build = (height: number) => buildFromSpec(parseDesignSpec({ specVersion: 1, storage: [{ piece: 'drinks-cabinet', height }] }, platformKnownItems()), 'x', { offer });
  const wrong = build(60);
  assert.equal(wrong.ok, false);
  assert.match((wrong as { problems: { message: string }[] }).problems[0]!.message, /would not work that way: .*hinge/);
  assert.equal(build(110).ok, true);
});

test('what was not kept is said at every screen size, over an open Size panel too', () => {
  const css = (file: string) => readFileSync('src/presentation/editor/' + file, 'utf8'), shell = css('editor-shell.js'), runtime = css('editor-runtime.ts');
  assert.match(shell, /className = always \? 'edit-notice' : 'mobile-feedback'/);
  assert.match(css('mobile.css').split('@media')[0]!, /\.edit-notice\{position:absolute/, 'styled outside the phone rules');
  assert.doesNotMatch(css('focused-editing.css'), /edit-notice/, 'and not hidden while a size is set');
  for (const said of ['editRefused(misfit)', 'notice']) assert.ok(new RegExp('shell\\.toast\\(' + said.replace(/[()]/g, '\\$&') + ', undefined, \\d+, true\\)').test(runtime), said);
});
