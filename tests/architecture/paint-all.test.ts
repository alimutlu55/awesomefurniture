import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

function twoPieces() {
  const model = createEditorModel(platform), first = model.activeCabinet();
  const second = structuredClone(first); second.id = first.id + 1; second.x = first.x + 250;
  model.scene.wardrobes.push(second);
  let checkpoints = 0, discarded = 0;
  const messages: string[] = [];
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => { checkpoints++; }, discardCheckpoint: () => { discarded++; }, report: m => messages.push(m) });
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
  commands.paintAllPalette('cashmere-sand-oak');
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
  assert.equal(commands.paintPiece(9999, { kind: 'palette', id: 'light-oak-angora' }), 0);
  assert.equal(commands.paintEveryPiece({ kind: 'handleFinish', finish: 'matte_black' }), 2);
  for (const w of model.scene.wardrobes) assert.equal(resolveMaterials(w.state).handleFinish, 'matte_black');
});

test('the picked pieces take the finish together, in one undo step; the others keep theirs', () => {
  const { model, commands, counts } = twoPieces();
  const third = structuredClone(model.scene.wardrobes[1]!); third.id += 1; third.x += 250; model.scene.wardrobes.push(third);
  const [first, second] = model.scene.wardrobes;
  assert.equal(commands.paintSomePieces([first!.id, third.id], { kind: 'decor', zone: 'fronts', id: 'egger-u999-pm' }), 2);
  assert.equal(resolveMaterials(first!.state).frontDecorId, 'egger-u999-pm');
  assert.equal(resolveMaterials(third.state).frontDecorId, 'egger-u999-pm');
  assert.notEqual(resolveMaterials(second!.state).frontDecorId, 'egger-u999-pm');
  assert.deepEqual(counts(), { checkpoints: 1, discarded: 0 });
  // Nothing picked, or nothing to change: no undo step is left behind.
  assert.equal(commands.paintSomePieces([], { kind: 'decor', zone: 'fronts', id: 'egger-u999-pm' }), 0);
  assert.equal(commands.paintSomePieces([first!.id], { kind: 'decor', zone: 'fronts', id: 'egger-u999-pm' }), 0);
  assert.deepEqual(counts(), { checkpoints: 2, discarded: 1 });
});

test('a finish chosen for one part changes that part only, even when the fronts followed the inside', async () => {
  const { createDesignCommands } = await import('../../src/planner/application/commands/design-commands');
  const { model } = twoPieces(), state = model.activeCabinet().state;
  state.materials = { ...resolveMaterials(state), carcassDecorId: 'egger-h1318-st10', frontDecorId: 'egger-h1318-st10', linkedDecors: true };
  let checkpoints = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { checkpoints++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(commands.setOwnDecor('fronts', 'egger-h3734-st9'), true);
  assert.equal(resolveMaterials(state).frontDecorId, 'egger-h3734-st9');
  assert.equal(resolveMaterials(state).carcassDecorId, 'egger-h1318-st10', 'the inside keeps its oak');
  assert.equal(resolveMaterials(state).linkedDecors, false);
  assert.equal(commands.setOwnDecor('carcass', 'egger-w1100-pm'), true);
  assert.equal(resolveMaterials(state).frontDecorId, 'egger-h3734-st9', 'the fronts keep their walnut');
  assert.equal(commands.setOwnDecor('carcass', 'egger-w1100-pm'), false, 'the same choice again is no change');
  assert.equal(checkpoints, 2, 'one undo step for each real change');
});
