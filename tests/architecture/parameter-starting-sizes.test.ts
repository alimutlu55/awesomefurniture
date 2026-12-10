import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { defineParameter, type ParameterDefinition } from '../../src/domain/construction/parameter-registry';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

/** B51: starting sizes stamped on a new piece, presets' own sizes and the wall unit's height read at creation. */

const readAtCreation: ParameterDefinition<'probeAtCreation'> = {
  key: 'probeAtCreation', unit: 'mm', platform: { min: 100, max: 200, step: 1 }, levels: ['business'], group: 'boards',
  label: 'Probe', field: false, readAtCreation: true, saved: () => undefined, fallback: () => 150, appliesTo: () => true,
};

test('starting sizes · a value read at creation is the business level only, never assigned, with no field', () => {
  const entry = defineParameter(readAtCreation);
  assert.equal(entry.readAtCreation, true);
  assert.equal(entry.assign, undefined);
  assert.equal(entry.field, false);
  assert.throws(() => defineParameter({ ...readAtCreation, levels: ['business', 'piece'] }), /only the business level/);
  assert.throws(() => defineParameter({ ...readAtCreation, levels: ['piece'] }), /only the business level/);
  assert.throws(() => defineParameter({ ...readAtCreation, assign: design => design }), /never assigned/);
  assert.throws(() => defineParameter({ ...readAtCreation, field: true }), /no editor field/);
  const { field: _field, ...defaultField } = readAtCreation;
  assert.throws(() => defineParameter(defaultField), /no editor field/);
  // Without it, the business level still asks for assign.
  const { readAtCreation: _read, ...plain } = readAtCreation;
  assert.throws(() => defineParameter(plain), /the business level requires assign or readAtCreation/);
});

const contents = (design: EditorDesign) => (design.secs[0] ?? []).map(item => `${item.k} ${item.h}`);
const startAt = (design: EditorDesign, size: Partial<Record<'w' | 'h' | 'd', number>>) => furnitureModule(design).startAt(design, size);
const kitchenScene = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene) };
};

test('starting sizes · a wardrobe starts at any size inside its range, and keeps an axis already at it', () => {
  const wardrobe = createInitialDesign(), before = structuredClone(wardrobe);
  const started = startAt(wardrobe, { w: 240, h: 240, d: 60 });
  assert.ok(started);
  assert.deepEqual([started.w, started.h, started.d], [240, 240, 60]);
  assert.deepEqual(wardrobe, before);
  assert.deepEqual(startAt(wardrobe, { w: 200 }), wardrobe);
  assert.equal(startAt(wardrobe, { w: 700 }), null);
  assert.equal(startAt(wardrobe, { h: 170 }), null);
  const shaped = { ...wardrobe, shape: { template: 'regular' as const, top: [{ x: 0, y: 230 }, { x: 200, y: 230 }] } };
  assert.equal(startAt(shaped, { w: 240 }), null);
});

test('starting sizes · a kitchen unit is no wider than what it holds is made in', () => {
  const dishwasher = createKitchenDesign('base', 'dishwasher');
  assert.equal(startAt(dishwasher, { w: 60.6 })?.w, 60.6);
  assert.equal(startAt(dishwasher, { w: 60.7 }), null);
  assert.equal(startAt(dishwasher, { w: 50 })?.w, 50);
  const hood = createKitchenDesign('upper', 'hood');
  assert.equal(startAt(hood, { w: 90.6 })?.w, 90.6);
  assert.equal(startAt(hood, { w: 90.7 }), null);
  const corner = createKitchenDesign('base', 'corner');
  assert.equal(startAt(corner, { w: 120.6 })?.w, 120.6);
  assert.equal(startAt(corner, { w: 120.7 }), null);
  // A plain unit takes any width inside its range.
  assert.equal(startAt(createKitchenDesign('base', 'base'), { w: 150 })?.w, 150);
  assert.equal(startAt(createKitchenDesign('base', 'base'), { w: 151 }), null);
});

test('starting sizes · a new height re-shares a kitchen unit\'s contents in the proportions they have', () => {
  const drawers = createKitchenDesign('base', 'drawers');
  assert.deepEqual(contents(drawers), ['pan 27.9', 'pan 27.9', 'cutlery 18.6']);
  const taller = startAt(drawers, { h: 90 });
  assert.ok(taller);
  assert.equal(taller.h, 90);
  // Inside 78.4 (90 less the 8 cm plinth and two 1.8 cm boards), shared 3 : 3 : 2.
  assert.deepEqual(contents(taller), ['pan 29.4', 'pan 29.4', 'cutlery 19.6']);
  // An oven keeps its 60 cm: the piece's own fitting heights clamp the share.
  assert.deepEqual(contents(startAt(createKitchenDesign('base', 'oven-under'), { h: 90 })!), ['cutlery 15.17', 'oven 60']);
  assert.deepEqual(contents(startAt(createKitchenDesign('base', 'dishwasher'), { h: 90 })!), ['dishwasher 78.4']);
  // A plain unit has nothing to share; the depth is only the depth.
  const base = startAt(createKitchenDesign('base', 'base'), { h: 90, d: 60 });
  assert.deepEqual([base?.h, base?.d, contents(base!)], [90, 60, []]);
  assert.equal(startAt(drawers, { h: 101 }), null);
});

test('starting sizes · a duplicated wall unit keeps the height of the unit it copies', () => {
  const { scene, commands } = kitchenScene();
  commands.addKitchenUnit('base');
  const upper = commands.addKitchenUnit('upper');
  assert.equal(upper?.y, 142);
  upper!.y = 160;
  const copy = commands.duplicateKitchenUnit();
  assert.ok(copy);
  assert.equal(copy.y, 160);
  assert.equal(scene.wardrobes.length, 3);
  // A new wall unit still hangs at the registry's 142 cm.
  assert.equal(commands.addKitchenUnit('upper')?.y, 142);
});
