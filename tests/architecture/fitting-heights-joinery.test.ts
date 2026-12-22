import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createHeightFit } from '../../src/application/commands/height-fit';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorModel } from '../../src/application/projects/editor-model';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { param } from '../../src/domain/construction/parameters';
import { smallestFront } from '../../src/domain/kitchen/kitchen-fit';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { fittingHeightsOf } from '../../src/domain/wardrobe/fitting-size-values';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import { editorPaths } from './fitting-heights-probe';

/** B50 with joinery installed: its 18–25 cm wardrobe drawers and 12–18 cm cutlery drawers are stamped on new pieces and
 * offered by Add item, the top-edge drag and the height field, and kept by the move check (own file: it installs a
 * catalog for the whole process). */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);

test('joinery · a new wardrobe offers its 18–25 cm drawers', () => {
  const state = createEditorModel(testStudio).activeCabinet().state;
  assert.deepEqual(state.construction?.fittingHeightsMm, { drawer: { min: 180, max: 250 } });
  assert.deepEqual([param(testStudio, state, 'drawerMinHeight'), param(testStudio, state, 'drawerMaxHeight')], [180, 250]);
  assert.deepEqual(editorPaths(state, 'drawer', testStudio), {
    add: 22, drag: [18, 25], field: [18, 25], move: { refused: 17, refusedValid: false, valid: 18, validValid: true },
  });
});

test('joinery · a new base unit, emptied, offers its 12–40 cm drawers (its kitchen defaults for the one drawer, D4)', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const base = createSceneCommands(() => scene, { studioCtx: testStudio }).addKitchenUnit('base');
  assert.ok(base);
  assert.deepEqual(base.state.construction?.fittingHeightsMm, { drawer: { min: 120 } }, 'its highest the kitchen drawer\'s own 40 cm');
  assert.deepEqual(editorPaths(base.state, 'drawer', testStudio), {
    add: 28, drag: [12, 40], field: [12, 40], move: { refused: 11, refusedValid: false, valid: 12, validValid: true },
  });
  // The base unit's other fittings, the hob among them, still close a 10 cm leftover.
  assert.equal(smallestFront(base.state), 10);
});

test('joinery · drawer defaults with the lowest above the highest are refused, naming both keys', () => {
  const joinery = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
  joinery.parameters.drawerMinHeight.defaults.wardrobe = 280;
  joinery.parameters.drawerMaxHeight.defaults.wardrobe = 200;
  assert.throws(() => deserializeBusinessProfile(JSON.stringify(joinery)),
    (error: Error) => /drawerMinHeight/.test(error.message) && /drawerMaxHeight/.test(error.message) && /may not exceed/.test(error.message));
});

test('joinery · a new desk for a tall person is as high as its 18–25 cm drawers go, and then goes down for a child', () => {
  const { heightSteps, fitHeight } = createHeightFit({ studioCtx: testStudio });
  for (const personHeight of [170, 180, 190, 200]) {
    const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, personHeight }, commands = createSceneCommands(() => scene, { studioCtx: testStudio });
    const desk = commands.addCabinet(false, 'regular', undefined, { preset: 'desk' })!;
    const drawers = desk.state.secs.flat(), { min, max } = fittingHeightsOf(desk.state, 'drawer');
    assert.ok(drawers.length && drawers.every(it => it.k === 'drawer' && it.h >= min - .01 && it.h <= max + .01), `${personHeight} cm: ${drawers.map(it => it.h)}`);
    assert.equal(desk.state.h, personHeight === 170 ? 75 : 78, 'as near to theirs as the drawers let it');
    commands.setPieceUser({ key: 'child', height: 120 });
    const [step] = heightSteps(scene), fit = step && fitHeight(scene, step);
    assert.ok(fit?.ok, `the height offered for a child can be taken: ${JSON.stringify(step)}`);
    assert.equal(fit.scene.wardrobes[0]!.state.h, step!.to);
    assert.equal(fit.scene.wardrobes[0]!.state.secs.flat().length, drawers.length, 'with every drawer kept');
  }
});

test('joinery · its 19 mm boards take nothing of a new desk\'s 60 cm for the knees', () => {
  for (const w of [130, undefined]) {
    const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
    const { state } = createSceneCommands(() => scene, { studioCtx: testStudio }).addCabinet(false, 'regular', undefined, { preset: 'desk', ...(w ? { w } : {}) })!;
    assert.equal(sectionWidths(testStudio, state)[1], 60);
  }
});
