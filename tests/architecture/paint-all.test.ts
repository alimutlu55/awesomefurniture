import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/application/projects/editor-model';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { resolveMaterials } from '../../src/domain/materials/configured-materials';

function twoPieces() {
  const model = createEditorModel(), first = model.activeCabinet();
  const second = structuredClone(first); second.id = first.id + 1; second.x = first.x + 250;
  model.scene.wardrobes.push(second);
  let checkpoints = 0, discarded = 0;
  const messages: string[] = [];
  const commands = createSceneCommands(() => model.scene, { checkpoint: () => { checkpoints++; }, discardCheckpoint: () => { discarded++; }, report: m => messages.push(m) });
  return { model, commands, counts: () => ({ checkpoints, discarded }), messages };
}

test('paint all: one decor on every piece in one undo step', () => {
  const { model, commands, counts } = twoPieces();
  assert.equal(commands.paintAllDecor('fronts', 'egger-u968-pm'), 2);
  for (const w of model.scene.wardrobes) assert.equal(resolveMaterials(w.state).frontDecorId, 'egger-u968-pm');
  assert.deepEqual(counts(), { checkpoints: 1, discarded: 0 });
  // Again: nothing changes, so the step is taken back.
  assert.equal(commands.paintAllDecor('fronts', 'egger-u968-pm'), 0);
  assert.deepEqual(counts(), { checkpoints: 2, discarded: 1 });
});

test('paint all: palettes, handles and fittings reach every piece; a part a piece cannot take leaves it as it was', () => {
  const { model, commands } = twoPieces();
  commands.paintAllPalette('cashmere-wild-oak');
  for (const w of model.scene.wardrobes) assert.equal(resolveMaterials(w.state).frontDecorId, 'egger-u702-pm');
  commands.setAllHandleFinish('matte_black');
  commands.setAllAccessoryFinish('brushed_steel');
  for (const w of model.scene.wardrobes) {
    assert.equal(resolveMaterials(w.state).handleFinish, 'matte_black');
    assert.equal(resolveMaterials(w.state).internalAccessoryFinish, 'brushed_steel');
  }
  // A worktop is not a wardrobe's: nothing changes and nothing is reported as painted.
  assert.equal(commands.paintAllDecor('worktop', 'egger-h1318-st10-worktop-38'), 0);
});

test('give every piece this look: the others take the active piece\'s boards and handles', () => {
  const { model, commands } = twoPieces();
  const [first, second] = model.scene.wardrobes;
  first!.state.materials = { ...resolveMaterials(first!.state), carcassDecorId: 'egger-h3734-st9', frontDecorId: 'kronospan-k107-pw',
    handleFinish: 'matte_black', linkedDecors: false, handleKind: 'knob' };
  model.scene.activeWardrobe = first!.id;
  assert.ok(commands.matchAllToActive() >= 1);
  const look = resolveMaterials(second!.state);
  assert.equal(look.carcassDecorId, 'egger-h3734-st9');
  assert.equal(look.frontDecorId, 'kronospan-k107-pw');
  assert.equal(look.handleFinish, 'matte_black');
  assert.equal(look.handleKind, 'knob');
});

test('the brush paints the piece it taps, and only that piece, in one undo step', () => {
  const { model, commands, counts } = twoPieces();
  const [first, second] = model.scene.wardrobes;
  assert.equal(commands.paintPiece(second!.id, { kind: 'decor', zone: 'fronts', id: 'egger-h3734-st9' }), 1);
  assert.equal(resolveMaterials(second!.state).frontDecorId, 'egger-h3734-st9');
  assert.notEqual(resolveMaterials(first!.state).frontDecorId, 'egger-h3734-st9');
  assert.deepEqual(counts(), { checkpoints: 1, discarded: 0 });
  // A second tap on the same piece changes nothing and leaves no empty undo step.
  assert.equal(commands.paintPiece(second!.id, { kind: 'decor', zone: 'fronts', id: 'egger-h3734-st9' }), 0);
  assert.deepEqual(counts(), { checkpoints: 2, discarded: 1 });
  assert.equal(commands.paintPiece(9999, { kind: 'palette', id: 'warm-japandi' }), 0);
  assert.equal(commands.paintEveryPiece({ kind: 'handleFinish', finish: 'matte_black' }), 2);
  for (const w of model.scene.wardrobes) assert.equal(resolveMaterials(w.state).handleFinish, 'matte_black');
});
