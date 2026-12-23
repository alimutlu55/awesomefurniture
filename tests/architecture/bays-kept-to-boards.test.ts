import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorEdits } from '../../src/editor/application/editor-edits';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

const done = () => new Promise<void>(end => { setImmediate(end); });

test('a piece whose boards become thicker keeps the bays they leave room for, in the same step to undo', async () => {
  const model = createEditorModel(PLATFORM_STUDIO), { history } = createEditorEdits(PLATFORM_STUDIO, model), bays = () => model.activeCabinet().state.n;
  Object.assign(model.activeCabinet().state, { w: 109, n: 4, doors: 'none' });
  assert.equal(createWardrobeGeometry(PLATFORM_STUDIO, () => model.activeCabinet().state).maxN(), 4);
  history.checkpoint();
  model.activeCabinet().state.construction = { joints: 'cam', back: 'nailed', panelThicknessMm: 25 };
  await done();
  assert.deepEqual([bays(), history.undoCount], [3, 1]);
  history.undo();
  assert.deepEqual([bays(), model.activeCabinet().state.construction?.panelThicknessMm], [4, undefined]);
});

test('an edit takes no bay from a piece it did not touch', async () => {
  const model = createEditorModel(PLATFORM_STUDIO), { history } = createEditorEdits(PLATFORM_STUDIO, model), piece = model.activeCabinet();
  Object.assign(piece.state, { w: 109, n: 5, doors: 'none' });
  history.checkpoint();
  model.scene.maxReach = 210;
  await done();
  assert.equal(piece.state.n, 5);
});
