import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { defineParameter, type ParameterDefinition } from '../../src/domain/construction/parameter-registry';
import { PARAMETERS, parameter } from '../../src/domain/construction/parameters';
import { FURNITURE, furnitureModule } from '../../src/domain/furniture/furniture';
import { SIZE_KINDS, sizeKindOf } from '../../src/domain/furniture/size-kinds';
import { SIZE_LIMIT_PARAMETERS } from '../../src/domain/furniture/size-limit-parameters';
import {
  ELEVATION_PARAMETERS, PRESET_SIZE_PARAMETERS, STARTING_PARAMETERS, STARTING_SIZE_PARAMETERS,
} from '../../src/domain/furniture/starting-size-parameters';
import { FITTING_HEIGHT_PARAMETERS } from '../../src/domain/make/fitting-size-parameters';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { kitchenUnit } from '../../src/domain/kitchen/kitchen-units';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

/** B51: starting sizes stamped on a new piece, presets' own sizes and the wall unit's height read at creation. */

const readAtCreation: ParameterDefinition<'probeAtCreation'> = {
  key: 'probeAtCreation', unit: 'mm', platform: { min: 100, max: 200, step: 1 }, levels: ['business'], group: 'boards',
  label: 'Probe', field: false, readAtCreation: true, saved: () => undefined, fallback: () => 150, appliesTo: () => true,
};

const AXES = [['w', 'Width', 'width'], ['h', 'Height', 'height'], ['d', 'Depth', 'depth']] as const;
const shape = (p: typeof STARTING_PARAMETERS[number]) => ({
  key: p.key, label: p.label, min: p.platform.min, max: p.platform.max, fallback: p.fallback(createInitialDesign()),
  read: p.readAtCreation ?? false,
});

test('starting sizes · twenty-three parameters: twelve starting sizes, ten preset sizes, one wall unit height', () => {
  assert.equal(STARTING_PARAMETERS.length, 23);
  const wardrobe = createInitialDesign();
  // Starting sizes: from each size kind, its platform, today's new wardrobe or the unit's registry size.
  assert.deepEqual(STARTING_SIZE_PARAMETERS.map(shape), SIZE_KINDS.flatMap(kind => AXES.map(([axis, word, label]) => ({
    key: `${kind.key}Default${word}`, label: `${kind.name}: default ${label}`, min: kind.platform[axis][0] * 10, max: kind.platform[axis][1] * 10,
    fallback: (kind.unit ? kitchenUnit(kind.unit)[axis] : wardrobe[axis]) * 10, read: false,
  }))));
  assert.deepEqual(STARTING_SIZE_PARAMETERS.map(p => p.key), ['wardrobeDefaultWidth', 'wardrobeDefaultHeight', 'wardrobeDefaultDepth',
    'baseUnitDefaultWidth', 'baseUnitDefaultHeight', 'baseUnitDefaultDepth', 'upperUnitDefaultWidth', 'upperUnitDefaultHeight',
    'upperUnitDefaultDepth', 'tallUnitDefaultWidth', 'tallUnitDefaultHeight', 'tallUnitDefaultDepth']);
  assert.deepEqual(STARTING_SIZE_PARAMETERS.map(p => p.fallback(wardrobe)),
    [2000, 2300, 600, 600, 860, 580, 600, 700, 350, 600, 2150, 580]);
  // Preset sizes: each axis a preset declares, on its unit's platform, its own size as the fallback.
  const sized = KITCHEN_PRESETS.flatMap(preset => 'size' in preset ? (['w', 'h'] as const).filter(axis => axis in preset.size).map(axis => {
    const kind = SIZE_KINDS.find(kind => kind.unit === preset.unit)!, own = (preset.size as { w?: number; h?: number })[axis]!;
    const key = preset.key.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) + 'Preset' + (axis === 'w' ? 'Width' : 'Height');
    return { key, label: `${preset.name}: ${axis === 'w' ? 'width' : 'height'}`, min: kind.platform[axis][0] * 10, max: kind.platform[axis][1] * 10,
      fallback: own * 10, read: true };
  }) : []);
  assert.deepEqual(PRESET_SIZE_PARAMETERS.map(shape), sized);
  assert.deepEqual(PRESET_SIZE_PARAMETERS.map(p => `${p.key} ${p.fallback(wardrobe)}`), ['liftPresetWidth 800', 'liftPresetHeight 400',
    'microwavePresetWidth 600', 'microwavePresetHeight 480', 'hoodPresetWidth 600', 'hoodPresetHeight 400', 'cargoPresetWidth 300',
    'cornerPresetWidth 1000', 'cargoTallPresetWidth 400', 'fridgeTallPresetHeight 1900']);
  // The wall unit's height: 1000–2000 mm, today's 142 cm.
  assert.deepEqual(ELEVATION_PARAMETERS.map(shape),
    [{ key: 'upperUnitElevation', label: 'Wall cabinet: height above the floor', min: 1000, max: 2000, fallback: 1420, read: true }]);
  for (const p of STARTING_PARAMETERS) {
    assert.equal(p.unit, 'mm', p.key);
    assert.equal(p.platform.step, 1, p.key);
    assert.deepEqual(p.levels, ['business'], p.key);
    assert.equal(p.group, 'boards', p.key);
    assert.equal(p.field, false, p.key);
    assert.equal(p.saved(wardrobe), undefined, p.key);
    assert.equal(typeof p.assign, p.readAtCreation ? 'undefined' : 'function', p.key);
  }
  // Registered after the fitting heights and before the size limits, which stay last.
  assert.equal(PARAMETERS.length, 115);
  const keys = PARAMETERS.map(p => p.key), first = keys.indexOf(STARTING_PARAMETERS[0]!.key);
  assert.equal(keys[first - 1], FITTING_HEIGHT_PARAMETERS.at(-1)!.key);
  assert.deepEqual(keys.slice(first, first + 23), STARTING_PARAMETERS.map(p => p.key));
  assert.deepEqual(keys.slice(-24), SIZE_LIMIT_PARAMETERS.map(p => p.key));
  // Keys are literal types.
  assert.equal(parameter('liftPresetWidth').label, 'Lift-up wall cabinet: width');
  assert.equal(parameter('cargoTallPresetWidth').label, 'Tall cargo: width');
  assert.equal(parameter('upperUnitElevation').fallback(wardrobe), 1420);
  // @ts-expect-error a sink declares no size of its own
  assert.throws(() => parameter('sinkTopPresetWidth'), /Unknown parameter/);
  // @ts-expect-error a base unit stands on the floor
  assert.throws(() => parameter('baseUnitElevation'), /Unknown parameter/);
});

test('starting sizes · each applies to its own size kind only', () => {
  const pieces = [createInitialDesign(), ...FURNITURE.flatMap(module => module.newDesigns()),
    { ...createInitialDesign(), piecePreset: 'chest' } as EditorDesign];
  for (const p of STARTING_PARAMETERS) {
    const kind = SIZE_KINDS.find(kind => p.key.startsWith(kind.key))
      ?? SIZE_KINDS.find(kind => kind.unit === KITCHEN_PRESETS.find(preset => p.key.startsWith(preset.key.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) + 'Preset'))?.unit);
    assert.ok(kind, p.key);
    for (const piece of pieces) assert.equal(p.appliesTo(piece), sizeKindOf(piece)?.key === kind.key, `${p.key} on ${piece.unit ?? piece.piecePreset ?? 'wardrobe'}`);
  }
});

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
