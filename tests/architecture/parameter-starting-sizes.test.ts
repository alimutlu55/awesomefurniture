import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { resolveCatalog, type Catalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { presetStartingSize, presetStartingValues, startingElevation } from '../../src/furniture/domain/catalog/starting-values';
import { defineParameter, type ParameterDefinition } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS, parameter } from '../../src/furniture/domain/construction/parameters';
import { FURNITURE, furnitureModule } from '../../src/furniture/domain/furniture';
import { piecePreset } from '../../src/furniture/domain/piece-presets';
import { SIZE_KINDS, sizeKindOf } from '../../src/furniture/domain/size-kinds';
import { SIZE_LIMIT_PARAMETERS } from '../../src/furniture/domain/size-limit-parameters';
import {
  ELEVATION_PARAMETERS, HANG_HEIGHT_PARAMETERS, PRESET_SIZE_PARAMETERS, STARTING_PARAMETERS, STARTING_SIZE_PARAMETERS,
} from '../../src/furniture/domain/starting-size-parameters';
import { FITTING_HEIGHT_PARAMETERS } from '../../src/furniture/domain/construction/fitting-size-parameters';
import { createKitchenDesign, kitchenPreset, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
const platformPort = studioContext(platformCatalog());

/** B51: starting sizes stamped on a new piece, presets' own sizes and the wall unit's height read at creation. */

const readAtCreation: ParameterDefinition<'probeAtCreation'> = {
  key: 'probeAtCreation', unit: 'mm', platform: { min: 100, max: 200, step: 1 }, levels: ['business'], group: 'startingSizes',
  label: 'Probe', help: 'A value read at creation, for this test.', field: false, readAtCreation: true, saved: () => undefined, fallback: () => 150, appliesTo: () => true,
};

const AXES = [['w', 'Width', 'width'], ['h', 'Height', 'height'], ['d', 'Depth', 'depth']] as const;
const shape = (p: typeof STARTING_PARAMETERS[number]) => ({
  key: p.key, label: p.label, min: p.platform.min, max: p.platform.max, fallback: p.fallback(createInitialDesign(), PLATFORM_STUDIO),
  read: p.readAtCreation ?? false,
});

test('starting sizes · a hundred parameters: eighty-one starting sizes, twelve preset sizes, one wall unit height, six hanging heights', () => {
  // B81's four dressing presets brought three starting sizes each: 35 became 47; C5's hung sideboard and TV unit two more;
  // the ready-made rooms' fifteen storage pieces three each and four hanging heights (wall shelves, wall cupboard, tall
  // bathroom cabinet, mirror cabinet): 98; the wine cooler's width and the bar-height cabinet's height: 100.
  assert.equal(STARTING_PARAMETERS.length, 100);
  const wardrobe = createInitialDesign();
  // Starting sizes: from each size kind, its platform, today's new wardrobe, the unit's registry size or the storage
  // preset's size (B53).
  assert.deepEqual(STARTING_SIZE_PARAMETERS.map(shape), SIZE_KINDS.flatMap(kind => AXES.map(([axis, word, label]) => ({
    key: `${kind.key}Default${word}`, label: `${kind.name}: default ${label}`, min: kind.platform[axis][0] * 10, max: kind.platform[axis][1] * 10,
    fallback: (kind.preset ? piecePreset(PLATFORM_STUDIO, kind.preset)!.size[axis] : kind.unit ? kitchenUnit(kind.unit)[axis] : wardrobe[axis]) * 10, read: false,
  }))));
  assert.deepEqual(STARTING_SIZE_PARAMETERS.map(p => p.key), ['wardrobeDefaultWidth', 'wardrobeDefaultHeight', 'wardrobeDefaultDepth',
    'baseUnitDefaultWidth', 'baseUnitDefaultHeight', 'baseUnitDefaultDepth', 'upperUnitDefaultWidth', 'upperUnitDefaultHeight',
    'upperUnitDefaultDepth', 'tallUnitDefaultWidth', 'tallUnitDefaultHeight', 'tallUnitDefaultDepth',
    'chestPieceDefaultWidth', 'chestPieceDefaultHeight', 'chestPieceDefaultDepth', 'sideboardPieceDefaultWidth',
    'sideboardPieceDefaultHeight', 'sideboardPieceDefaultDepth', 'tvUnitPieceDefaultWidth', 'tvUnitPieceDefaultHeight',
    'tvUnitPieceDefaultDepth', 'shoeCabinetPieceDefaultWidth', 'shoeCabinetPieceDefaultHeight', 'shoeCabinetPieceDefaultDepth',
    'dressingHangingPieceDefaultWidth', 'dressingHangingPieceDefaultHeight', 'dressingHangingPieceDefaultDepth',
    'dressingDoublePieceDefaultWidth', 'dressingDoublePieceDefaultHeight', 'dressingDoublePieceDefaultDepth',
    'dressingDrawersPieceDefaultWidth', 'dressingDrawersPieceDefaultHeight', 'dressingDrawersPieceDefaultDepth',
    'dressingShoesPieceDefaultWidth', 'dressingShoesPieceDefaultHeight', 'dressingShoesPieceDefaultDepth',
    ...['bookcase', 'bookcaseCupboard', 'wallShelves', 'wallCupboard', 'displayCabinet', 'drinksCabinet', 'desk', 'storageBench', 'windowSeat',
      'lockers', 'tallCupboard', 'toyStorage', 'changingUnit', 'bathroomTall', 'mirrorCabinet']
      .flatMap(piece => ['Width', 'Height', 'Depth'].map(axis => `${piece}PieceDefault${axis}`))]);
  assert.deepEqual(STARTING_SIZE_PARAMETERS.map(p => p.fallback(wardrobe, PLATFORM_STUDIO)),
    [2000, 2300, 600, 600, 860, 580, 600, 700, 350, 600, 2150, 580, 800, 900, 450, 1800, 750, 450, 2000, 500, 400, 800, 1200, 350,
      1000, 2510, 600, 1000, 2510, 600, 600, 2510, 600, 600, 2510, 600,
      800, 2000, 350, 800, 2000, 350, 800, 600, 250, 800, 600, 350, 800, 1900, 400, 1000, 1200, 450, 1400, 750, 600, 1200, 450, 400,
      1600, 480, 500, 1200, 1900, 550, 600, 2000, 450, 1200, 800, 400, 800, 920, 500, 400, 1700, 350, 600, 700, 200]);
  // Preset sizes: each axis a preset declares, on its unit's platform, its own size as the fallback.
  const sized = KITCHEN_PRESETS.flatMap(preset => 'size' in preset ? (['w', 'h'] as const).filter(axis => axis in preset.size).map(axis => {
    const kind = SIZE_KINDS.find(kind => kind.unit === preset.unit)!, own = (preset.size as { w?: number; h?: number })[axis]!;
    const key = preset.key.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) + 'Preset' + (axis === 'w' ? 'Width' : 'Height');
    return { key, label: `${preset.name}: ${axis === 'w' ? 'width' : 'height'}`, min: kind.platform[axis][0] * 10, max: kind.platform[axis][1] * 10,
      fallback: own * 10, read: true };
  }) : []);
  assert.deepEqual(PRESET_SIZE_PARAMETERS.map(shape), sized);
  assert.deepEqual(PRESET_SIZE_PARAMETERS.map(p => `${p.key} ${p.fallback(wardrobe, PLATFORM_STUDIO)}`), ['wineCoolerPresetWidth 300', 'barCounterPresetHeight 1000', 'liftPresetWidth 800', 'liftPresetHeight 400',
    'microwavePresetWidth 600', 'microwavePresetHeight 480', 'hoodPresetWidth 600', 'hoodPresetHeight 400', 'cargoPresetWidth 300',
    'cornerPresetWidth 1000', 'cargoTallPresetWidth 400', 'fridgeTallPresetHeight 1900']);
  // The wall unit's height: 1000–2000 mm, today's 142 cm.
  assert.deepEqual(ELEVATION_PARAMETERS.map(shape),
    [{ key: 'upperUnitElevation', label: 'Wall cabinet: height above the floor', min: 1000, max: 2000, fallback: 1420, read: true }]);
  // C5: where a storage piece that may hang (a sideboard, a TV unit) hangs, to its underside: 100–1100 mm, 300 mm.
  assert.deepEqual(HANG_HEIGHT_PARAMETERS.map(shape), [
    { key: 'sideboardPieceHangHeight', label: 'Sideboard: hanging height', min: 100, max: 1100, fallback: 300, read: true },
    { key: 'tvUnitPieceHangHeight', label: 'TV unit: hanging height', min: 100, max: 1100, fallback: 300, read: true },
    // A piece that hangs first (wall shelves, a wall cupboard, a mirror cabinet) hangs at its own height, up to 2200 mm.
    { key: 'wallShelvesPieceHangHeight', label: 'Wall shelves: hanging height', min: 100, max: 2200, fallback: 1400, read: true },
    { key: 'wallCupboardPieceHangHeight', label: 'Wall cupboard: hanging height', min: 100, max: 2200, fallback: 1400, read: true },
    { key: 'bathroomTallPieceHangHeight', label: 'Tall bathroom cabinet: hanging height', min: 100, max: 1100, fallback: 300, read: true },
    { key: 'mirrorCabinetPieceHangHeight', label: 'Mirror cabinet: hanging height', min: 100, max: 2200, fallback: 1200, read: true },
  ]);
  for (const p of STARTING_PARAMETERS) {
    assert.equal(p.unit, 'mm', p.key);
    assert.equal(p.platform.step, 1, p.key);
    assert.deepEqual(p.levels, ['business'], p.key);
    assert.equal(p.group, 'startingSizes', p.key);
    assert.equal(p.field, false, p.key);
    assert.equal(p.saved(wardrobe, PLATFORM_STUDIO), undefined, p.key);
    assert.equal(typeof p.assign, p.readAtCreation ? 'undefined' : 'function', p.key);
  }
  // Registered after the fitting heights and before the size limits, which stay last.
  const keys = PARAMETERS.map(p => p.key), first = keys.indexOf(STARTING_PARAMETERS[0]!.key);
  assert.equal(keys[first - 1], FITTING_HEIGHT_PARAMETERS.at(-1)!.key);
  assert.deepEqual(keys.slice(first, first + STARTING_PARAMETERS.length), STARTING_PARAMETERS.map(p => p.key));
  assert.deepEqual(keys.slice(-SIZE_LIMIT_PARAMETERS.length), SIZE_LIMIT_PARAMETERS.map(p => p.key));
  // Keys are literal types.
  assert.equal(parameter('liftPresetWidth').label, 'Lift-up wall cabinet: width');
  assert.equal(parameter('cargoTallPresetWidth').label, 'Tall cargo: width');
  assert.equal(parameter('upperUnitElevation').fallback(wardrobe, PLATFORM_STUDIO), 1420);
  // @ts-expect-error a sink declares no size of its own
  assert.throws(() => parameter('sinkTopPresetWidth'), /Unknown parameter/);
  // @ts-expect-error a base unit stands on the floor
  assert.throws(() => parameter('baseUnitElevation'), /Unknown parameter/);
});

test('starting sizes · each applies to its own size kind only', () => {
  const pieces = [createInitialDesign(), ...FURNITURE.flatMap(module => module.newDesigns(PLATFORM_STUDIO)),
    { ...createInitialDesign(), piecePreset: 'chest' } as EditorDesign];
  for (const p of STARTING_PARAMETERS) {
    const kind = SIZE_KINDS.find(kind => p.key.startsWith(kind.key))
      ?? SIZE_KINDS.find(kind => kind.unit === KITCHEN_PRESETS.find(preset => p.key.startsWith(preset.key.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) + 'Preset'))?.unit);
    assert.ok(kind, p.key);
    for (const piece of pieces) assert.equal(p.appliesTo(piece, PLATFORM_STUDIO), sizeKindOf(PLATFORM_STUDIO, piece)?.key === kind.key, `${p.key} on ${piece.unit ?? piece.piecePreset ?? 'wardrobe'}`);
  }
});

test('starting sizes · a value read at creation is the business level only, never assigned, with no field', () => {
  const entry = defineParameter(readAtCreation);
  assert.equal(entry.readAtCreation, true);
  assert.equal(entry.assign, undefined);
  assert.equal(entry.field, false);
  assert.throws(() => defineParameter({ ...readAtCreation, levels: ['business', 'piece'] }), /only the business level/);
  assert.throws(() => defineParameter({ ...readAtCreation, levels: ['piece'] }), /only the business level/);
  assert.throws(() => defineParameter({ ...readAtCreation, assign: (design) => design }), /never assigned/);
  assert.throws(() => defineParameter({ ...readAtCreation, field: true }), /no editor field/);
  const { field: _field, ...defaultField } = readAtCreation;
  assert.throws(() => defineParameter(defaultField), /no editor field/);
  // Without it, the business level still asks for assign.
  const { readAtCreation: _read, ...plain } = readAtCreation;
  assert.throws(() => defineParameter(plain), /the business level requires assign or readAtCreation/);
});

const contents = (design: EditorDesign) => (design.secs[0] ?? []).map(item => `${item.k} ${item.h}`);
const startAt = (design: EditorDesign, size: Partial<Record<'w' | 'h' | 'd', number>>) => furnitureModule(design).startAt(PLATFORM_STUDIO, design, size);
const kitchenScene = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: platformPort }) };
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
  const dishwasher = createKitchenDesign(PLATFORM_STUDIO, 'base', 'dishwasher');
  assert.equal(startAt(dishwasher, { w: 60.6 })?.w, 60.6);
  assert.equal(startAt(dishwasher, { w: 60.7 }), null);
  assert.equal(startAt(dishwasher, { w: 50 })?.w, 50);
  const hood = createKitchenDesign(PLATFORM_STUDIO, 'upper', 'hood');
  assert.equal(startAt(hood, { w: 90.6 })?.w, 90.6);
  assert.equal(startAt(hood, { w: 90.7 }), null);
  const corner = createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner');
  assert.equal(startAt(corner, { w: 120.6 })?.w, 120.6);
  assert.equal(startAt(corner, { w: 120.7 }), null);
  // A plain unit takes any width inside its range.
  assert.equal(startAt(createKitchenDesign(PLATFORM_STUDIO, 'base', 'base'), { w: 150 })?.w, 150);
  assert.equal(startAt(createKitchenDesign(PLATFORM_STUDIO, 'base', 'base'), { w: 151 }), null);
});

test('starting sizes · a new height re-shares a kitchen unit\'s contents in the proportions they have', () => {
  // Its two pan drawers show equal fronts and the one over them two thirds of that, at every height (drawer-stacks.ts).
  const drawers = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers');
  assert.deepEqual(contents(drawers), ['drawer 27.4', 'drawer 29.2', 'drawer 17.8']);
  const taller = startAt(drawers, { h: 90 });
  assert.ok(taller);
  assert.equal(taller.h, 90);
  // Inside 78.4 (90 less the 8 cm plinth and two 1.8 cm boards), their fronts shared 3 : 3 : 2.
  assert.deepEqual(contents(taller), ['drawer 28.9', 'drawer 30.7', 'drawer 18.8']);
  // An oven keeps its 60 cm: the piece's own fitting heights clamp the share.
  assert.deepEqual(contents(startAt(createKitchenDesign(PLATFORM_STUDIO, 'base', 'oven-under'), { h: 90 })!), ['drawer 15.17', 'oven 60']);
  assert.deepEqual(contents(startAt(createKitchenDesign(PLATFORM_STUDIO, 'base', 'dishwasher'), { h: 90 })!), ['dishwasher 78.4']);
  // A plain unit starts empty and stays so; the depth is only the depth.
  const base = startAt(createKitchenDesign(PLATFORM_STUDIO, 'base', 'base'), { h: 90, d: 60 });
  assert.deepEqual([base?.h, base?.d, contents(base!)], [90, 60, []]);
  assert.equal(startAt(drawers, { h: 111 }), null);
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

const resolve = (parameters: Record<string, unknown>, presets?: readonly string[]) => resolveCatalog(completeProfile({ parameters, ...(presets ? { collections: { 'kitchen-presets': { allow: presets } } } : {}),
}) as never, { business: 'probe' });
const catalogOf = (parameters: Record<string, unknown>, presets?: readonly string[]) => {
  const result = resolve(parameters, presets);
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  return result.catalog;
};
/** A new unit as the kitchen command makes it: the preset's design, stamped with the preset's own starting values. */
const newUnit = (key: string, catalog: Catalog) => {
  const preset = kitchenPreset(key)!;
  return stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), createKitchenDesign(PLATFORM_STUDIO, preset.unit, preset.key), presetStartingValues(PLATFORM_STUDIO, preset, catalog.parameters));
};
const size = (design: EditorDesign) => [design.w, design.h, design.d];

test('starting sizes · the stamp takes a piece\'s own values instead of the business defaults, checked the same way', () => {
  const catalog = catalogOf({ baseUnitDefaultWidth: { defaults: { kitchen: 900 } } });
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base', 'base');
  assert.equal(stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), base).design.w, 90);
  assert.equal(stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), base, { baseUnitDefaultWidth: 450 }).design.w, 45);
  // Without a business default, an own value is still applied.
  assert.equal(stampNewPiece(withStamp(PLATFORM_STUDIO, catalogOf({})), base, { baseUnitDefaultWidth: 450 }).design.w, 45);
  // Checked against the business's range like its own default.
  const narrow = catalogOf({ baseUnitDefaultWidth: { min: 400, max: 900, defaults: { kitchen: 600 } } });
  assert.deepEqual(stampNewPiece(withStamp(PLATFORM_STUDIO, narrow), base, { baseUnitDefaultWidth: 300 }).skipped,
    [{ key: 'baseUnitDefaultWidth', value: 300, reason: 'outside-range' }]);
});

test('starting sizes · a new base unit takes the business width, unless what it holds is not made in it', () => {
  const catalog = catalogOf({ baseUnitDefaultWidth: { defaults: { kitchen: 900 } } });
  assert.deepEqual(size(newUnit('base', catalog).design), [90, 86, 58]);
  const dishwasher = newUnit('dishwasher', catalog);
  assert.equal(dishwasher.design.w, 60);
  assert.deepEqual(dishwasher.skipped, [{ key: 'baseUnitDefaultWidth', value: 900, reason: 'does-not-fit' }]);
});

test('starting sizes · a preset keeps its own size over the unit\'s, unless the business sets the preset\'s', () => {
  const units = catalogOf({ upperUnitDefaultWidth: { defaults: { kitchen: 900 } } });
  assert.equal(newUnit('upper', units).design.w, 90);
  assert.deepEqual(size(newUnit('lift', units).design), [80, 40, 35]);
  // A hood's width is the preset's own: the unit default does not reach it.
  assert.equal(newUnit('hood', units).design.w, 60);
  const hoods = catalogOf({ upperUnitDefaultWidth: { defaults: { kitchen: 900 } }, hoodPresetWidth: { defaults: { kitchen: 900 } } });
  assert.equal(newUnit('hood', hoods).design.w, 90);
  assert.deepEqual(presetStartingSize(PLATFORM_STUDIO, kitchenPreset('hood')!, hoods.parameters), { w: 90, h: 40, d: 35 });
});

test('starting sizes · a new wall unit hangs at the business height; a shelf and a sink keep their own', () => {
  const catalog = catalogOf({ upperUnitElevation: { defaults: { kitchen: 1500 } } });
  assert.equal(startingElevation(PLATFORM_STUDIO, 'upper', catalog.parameters), 150);
  assert.equal(startingElevation(PLATFORM_STUDIO, 'shelf', catalog.parameters), 142);
  assert.equal(startingElevation(PLATFORM_STUDIO, 'sink-top', catalog.parameters), 90);
  assert.equal(startingElevation(PLATFORM_STUDIO, 'base', catalog.parameters), 0);
  assert.equal(startingElevation(PLATFORM_STUDIO, 'upper', catalogOf({}).parameters), 142);
});
test('starting sizes · a starting height is stamped before the limits, which hold it', () => {
  const catalog = catalogOf({ baseUnitDefaultHeight: { defaults: { kitchen: 900 } }, baseUnitMinHeight: { defaults: { kitchen: 900 } } });
  const drawers = newUnit('drawers', catalog);
  assert.deepEqual(drawers.skipped, []);
  assert.equal(drawers.design.h, 90);
  assert.deepEqual(contents(drawers.design), ['drawer 28.9', 'drawer 30.7', 'drawer 18.8']);
  assert.deepEqual(drawers.design.construction?.sizeLimitsMm, { kind: 'baseUnit', h: { min: 900 } });
});

test('starting sizes · the catalog refuses a starting size outside the business\'s own limits', () => {
  const problems = (parameters: Record<string, unknown>, presets?: readonly string[]) => {
    const result = resolve(parameters, presets);
    return result.ok ? [] : result.problems;
  };
  // The business's own default outside its own limit.
  assert.deepEqual(problems({ baseUnitDefaultWidth: { defaults: { kitchen: 1000 } }, baseUnitMaxWidth: { defaults: { kitchen: 900 } } }, ['base']), [{
    path: 'parameters.baseUnitDefaultWidth.defaults.kitchen',
    message: '100 cm is outside Base cabinet widths 15–90 cm (parameters.baseUnitMaxWidth): a new one would not fit its own limits',
  }]);
  // Today's start outside a limit the business set (B91: the profile states that start).
  assert.deepEqual(problems({ baseUnitMinWidth: { defaults: { kitchen: 700 } } }, ['base', 'corner']), [{
    path: 'parameters.baseUnitDefaultWidth.defaults.kitchen',
    message: '60 cm is outside Base cabinet widths 70–150 cm (parameters.baseUnitMinWidth): a new one would not fit its own limits',
  }]);
  assert.deepEqual(problems({ wardrobeMaxWidth: { defaults: { wardrobe: 1500 } } }), [{
    path: 'parameters.wardrobeDefaultWidth.defaults.wardrobe',
    message: '200 cm is outside Wardrobe widths 20–150 cm (parameters.wardrobeMaxWidth): a new one would not fit its own limits',
  }]);
  assert.deepEqual(problems({ wardrobeMaxWidth: { defaults: { wardrobe: 1500 } }, wardrobeDefaultWidth: { defaults: { wardrobe: 1200 } } }), []);
  // A preset's business size outside the limit; inside it, the profile resolves.
  assert.deepEqual(problems({ cornerPresetWidth: { defaults: { kitchen: 950 } }, baseUnitMaxWidth: { defaults: { kitchen: 900 } } }, ['base', 'corner']), [{
    path: 'collections.kitchen-presets',
    message: 'offers Corner pull-out at 95 cm wide, outside Base cabinet widths 15–90 cm (parameters.baseUnitMaxWidth): leave it out or widen the limit',
  }]);
  assert.deepEqual(problems({ cornerPresetWidth: { defaults: { kitchen: 900 } }, baseUnitMaxWidth: { defaults: { kitchen: 900 } } }, ['base', 'corner']), []);
  // An appliance that keeps its width is reported as the preset; the unit's own start is not reported again.
  assert.deepEqual(problems({ baseUnitDefaultWidth: { defaults: { kitchen: 900 } }, baseUnitMinWidth: { defaults: { kitchen: 800 } } },
    ['base', 'dishwasher']).map(problem => problem.message), [
    'offers Dishwasher at 60 cm wide, outside Base cabinet widths 80–150 cm (parameters.baseUnitMinWidth): leave it out or widen the limit',
  ]);
  // A wardrobe's starting size is not a kitchen's.
  assert.deepEqual(problems({ wardrobeDefaultWidth: { defaults: { kitchen: 2400 } } }), [{
    path: 'parameters.wardrobeDefaultWidth.defaults.kitchen', message: 'this parameter does not apply to this kind',
  }]);
  // The public app's catalog resolves.
  assert.deepEqual(problems({}), []);
});

test('starting sizes · the public app makes every preset as before', () => {
  const platform = catalogOf({});
  const table = Object.fromEntries(['drawers', 'oven-under', 'lift', 'corner', 'cargo-tall', 'fridge-tall'].map(key => {
    const { design } = newUnit(key, platform);
    return [key, `${size(design).join(' × ')}: ${contents(design).join(', ')}`];
  }));
  assert.deepEqual(table, {
    drawers: '60 × 86 × 58: drawer 27.4, drawer 29.2, drawer 17.8',
    'oven-under': '60 × 86 × 58: drawer 14.4, oven 60',
    lift: '80 × 40 × 35: flap 36.4',
    corner: '100 × 86 × 58: corner 74.4',
    // The room above the cargo is left empty (a preset part with no kind).
    'cargo-tall': '40 × 215 × 58: cargo 160',
    'fridge-tall': '60 × 190 × 58: fridge 178.4',
  });
  // A preset's own values change nothing on the platform: each preset stamps exactly as it did with none.
  for (const preset of KITCHEN_PRESETS) {
    const raw = createKitchenDesign(PLATFORM_STUDIO, preset.unit, preset.key);
    assert.deepEqual(newUnit(preset.key, platform), stampNewPiece(withStamp(PLATFORM_STUDIO, platform), raw), preset.key);
    assert.deepEqual(presetStartingSize(PLATFORM_STUDIO, preset, platform.parameters), { w: raw.w, h: raw.h, d: raw.d }, preset.key);
  }
  assert.deepEqual(size(createInitialDesign()), [200, 230, 60]);
});

test('starting sizes · a height the contents do not fit in is refused, and the unit keeps its own', () => {
  const low = catalogOf({ baseUnitDefaultHeight: { defaults: { kitchen: 700 } } }, ['drawers', 'base']);
  const drawers = newUnit('drawers', low);
  assert.deepEqual(drawers.skipped, []);
  assert.equal(drawers.design.h, 70);
  // Inside 58.4 (70 less the 8 cm plinth and two 1.8 cm boards), their fronts shared 3 : 3 : 2.
  assert.deepEqual(contents(drawers.design), ['drawer 21.4', 'drawer 23.2', 'drawer 13.8']);
  // An oven is at least 58 cm: cutlery and oven no longer fit a 58.4 cm inside.
  const oven = newUnit('oven-under', low);
  assert.deepEqual(oven.skipped, [{ key: 'baseUnitDefaultHeight', value: 700, reason: 'does-not-fit' }]);
  assert.deepEqual([oven.design.h, ...contents(oven.design)], [86, 'drawer 14.4', 'oven 60']);
  assert.equal(presetStartingSize(PLATFORM_STUDIO, kitchenPreset('oven-under')!, low.parameters).h, 86);
  for (const key of ['oven-under', 'dishwasher', 'fridge-under'] as const) {
    const preset = kitchenPreset(key)!;
    assert.equal(startAt(createKitchenDesign(PLATFORM_STUDIO, preset.unit, preset.key), { h: 70 }), null, key);
  }
  assert.equal(startAt(createKitchenDesign(PLATFORM_STUDIO, 'upper', 'microwave'), { h: 35 }), null);
});

// The room a preset leaves empty is shared with its fittings: the oven tower's microwave would stand above a 150 cm inside.
test('starting sizes · the oven tower at 150 cm stands on shallower pan drawers; at 230 cm they and the microwave\'s space grow', () => {
  // The tower stands its oven on two pan drawers (designer review), so a shorter tower shares its height among them and
  // keeps the oven and the microwave in; before, the room under the oven was fixed and a 150 cm tower was refused.
  const short = startAt(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'oven-tower'), { h: 150 })!;
  assert.deepEqual(short.secs[0]!.map(it => [it.k, it.y ?? 0, it.h]), [['drawer', 0, 18.8], ['drawer', 0, 20.66], ['oven', 0, 58], ['microwave', 0, 36]]);
  const tall = startAt(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'oven-tower'), { h: 230 })!;
  assert.deepEqual(tall.secs[0]!.map(it => [it.k, it.y ?? 0, it.h]), [['drawer', 0, 30.2], ['drawer', 0, 32.08], ['oven', 0, 60], ['microwave', 0, 40.8]], 'stacked, in proportion');
});

test('starting sizes · every preset at its unit\'s lowest and highest height lays out validly, or is refused', () => {
  const table = KITCHEN_PRESETS.filter(preset => SIZE_KINDS.some(kind => kind.unit === preset.unit)).flatMap(preset =>
    kitchenUnit(preset.unit).sizes.h.map(h => {
      const started = startAt(createKitchenDesign(PLATFORM_STUDIO, preset.unit, preset.key), { h });
      const valid = started ? createWardrobeGeometry(PLATFORM_STUDIO, () => started as never).sectionLayoutValid(0) : null;
      return { preset: preset.key, h, result: started === null ? 'refused' : valid ? 'valid' : 'broken' };
    }));
  assert.deepEqual(table.filter(row => row.result === 'broken'), []);
  assert.deepEqual(table.filter(row => row.result === 'refused').map(row => `${row.preset} ${row.h}`),
    // The wine cooler, like the dishwasher, is an appliance of a usual height that does not fit the lowest base unit.
    ['oven-under 70', 'dishwasher 70', 'fridge-under 70', 'wine-cooler 70', 'microwave 35',
      // B80: a washer or dryer under the worktop, and the tower's two machines, do not fit their unit's lowest inside.
      'laundry-washer 70', 'laundry-dryer 70', 'laundry-tower 150']);
});
