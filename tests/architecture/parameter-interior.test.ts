import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { param, parameter, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { pieceConstruction } from '../../src/setup/domain/construction/piece-construction';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenShelfFit } from '../../src/furniture/domain/kitchen/kitchen-shelves';
import { isDefaultConstruction } from '../../src/design/domain/make/make-construction';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { minHangingDepthOf, railDropOf } from '../../src/furniture/domain/wardrobe/interior-values';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { assemblyGate } from '../../src/checks/domain/assembly-gate';
import { inspect } from '../../src/checks/domain/inspect';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { railsBehindDoors } from './interior-probe';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** B14: a hanging rail's drop, the depth a side-facing rail needs and a kitchen shelf's insets as parameters
 * (make/interior-parameters.ts), read through the piece (interior-values.ts, kitchen-shelves.ts). */

const RAIL_KEYS = ['railDrop', 'minHangingDepth'] as const;
const SHELF_KEYS = ['kitchenShelfBackGap', 'kitchenShelfFrontInset', 'kitchenShelfSideGap'] as const;
type Key = typeof RAIL_KEYS[number] | typeof SHELF_KEYS[number];
const kitchen = (unit = 'base') => Object.assign(createEditorState(platformPort), createKitchenDesign(PLATFORM_STUDIO, unit as never)) as EditorDesign;
const scene = (state: EditorDesign): EditorScene =>
  ({ wardrobes: [{ id: 1, name: 'P', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
const save = (state: EditorDesign) => createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), scene(state)));
const reopen = (json: string) => projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json))!.wardrobes[0]!.state;
const assign = (design: EditorDesign, key: Key, value: number) => {
  const next = parameter(key).assign!(design, value, PLATFORM_STUDIO);
  assert.ok(next, `${key} ${value}`);
  return next as EditorDesign;
};

test('interior · the platform ranges, every one a saved setting in mm without a field, at today\'s values', () => {
  const wardrobe = createEditorState(platformPort), unit = kitchen();
  assert.deepEqual(Object.fromEntries(RAIL_KEYS.map(key => [key, parameterRange(PLATFORM_STUDIO, wardrobe, key)])),
    { railDrop: { min: 40, max: 100 }, minHangingDepth: { min: 450, max: 600 } });
  assert.deepEqual(Object.fromEntries(SHELF_KEYS.map(key => [key, parameterRange(PLATFORM_STUDIO, unit, key)])),
    { kitchenShelfBackGap: { min: 0, max: 50 }, kitchenShelfFrontInset: { min: 0, max: 80 }, kitchenShelfSideGap: { min: 0, max: 10 } });
  assert.deepEqual([parameter('railDrop').platform.step, parameter('minHangingDepth').platform.step], [5, 10]);
  for (const key of [...RAIL_KEYS, ...SHELF_KEYS]) {
    const p = parameter(key);
    assert.equal(p.unit, 'mm', key);
    assert.equal(p.field, false, key);
    assert.equal(p.group, 'interior', key);
    assert.deepEqual(p.levels, ['business', 'piece'], key);
  }
  assert.deepEqual(RAIL_KEYS.map(key => pieceConstruction(PLATFORM_STUDIO, wardrobe)[key]), [60, 530]);
  assert.deepEqual(SHELF_KEYS.map(key => pieceConstruction(PLATFORM_STUDIO, unit)[key]), [14, 40, 5]);
});

test('interior · rails belong to wardrobes and storage pieces, shelf insets to kitchen units with a carcass', () => {
  const wardrobe = createEditorState(platformPort), unit = kitchen();
  for (const key of RAIL_KEYS) {
    assert.equal(parameter(key).appliesTo(unit, PLATFORM_STUDIO), false, key);
    assert.equal(parameter(key).assign!(unit, parameter(key).platform.min, PLATFORM_STUDIO), null, key);
  }
  for (const key of SHELF_KEYS) {
    assert.equal(parameter(key).appliesTo(wardrobe, PLATFORM_STUDIO), false, key);
    assert.equal(parameter(key).assign!(wardrobe, parameter(key).platform.min, PLATFORM_STUDIO), null, key);
    for (const u of ['sink-top', 'hob-top', 'filler', 'end-panel']) assert.equal(parameter(key).appliesTo(kitchen(u), PLATFORM_STUDIO), false, `${key} ${u}`);
    for (const u of ['base', 'upper', 'tall']) assert.equal(parameter(key).appliesTo(kitchen(u), PLATFORM_STUDIO), true, `${key} ${u}`);
  }
});

test('interior · assign writes the piece, constructionOf keeps whole millimetres on the steps', () => {
  let design: EditorDesign = createEditorState(platformPort);
  design = assign(design, 'railDrop', 80);
  design = assign(design, 'minHangingDepth', 500);
  assert.equal(railDropOf(design), 8);
  assert.equal(minHangingDepthOf(design), 50);
  assert.deepEqual(RAIL_KEYS.map(key => param(PLATFORM_STUDIO, design, key)), [80, 500]);
  assert.equal(isDefaultConstruction(constructionOf(design)), false);
  let unit: EditorDesign = kitchen();
  unit = assign(unit, 'kitchenShelfBackGap', 0);
  unit = assign(unit, 'kitchenShelfFrontInset', 80);
  unit = assign(unit, 'kitchenShelfSideGap', 10);
  assert.deepEqual(kitchenShelfFit(unit), { backGap: 0, frontInset: 8, sideGap: 1 });
  const odd = constructionOf({ construction: { railDropMm: 62, minHangingDepthMm: 535, kitchenShelfBackGapMm: 51, kitchenShelfFrontInsetMm: 1.5, kitchenShelfSideGapMm: -1 } });
  assert.deepEqual([odd.railDropMm, odd.minHangingDepthMm, odd.kitchenShelfBackGapMm, odd.kitchenShelfFrontInsetMm, odd.kitchenShelfSideGapMm],
    [undefined, undefined, undefined, undefined, undefined]);
  assert.equal(isDefaultConstruction(odd), true);
});

test('interior · the five values save and reopen; the codec refuses values off the range or step', () => {
  const state = createEditorState(platformPort);
  state.construction = { ...constructionOf(state), railDropMm: 75, minHangingDepthMm: 560 };
  const json = save(state), back = reopen(json);
  assert.equal(railDropOf(back), 7.5);
  assert.equal(minHangingDepthOf(back), 56);
  assert.equal(save(back), json, 'stable after a second save');
  const unit = kitchen();
  unit.construction = { ...constructionOf(unit), kitchenShelfBackGapMm: 20, kitchenShelfFrontInsetMm: 30, kitchenShelfSideGapMm: 2 };
  const unitJson = save(unit);
  assert.deepEqual(kitchenShelfFit(reopen(unitJson)), { backGap: 2, frontInset: 3, sideGap: .2 });
  for (const [field, value] of [['railDropMm', 62], ['railDropMm', 105], ['minHangingDepthMm', 535], ['minHangingDepthMm', 440]] as const) {
    const doc = JSON.parse(json);
    doc.wardrobes[0].construction[field] = value;
    assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(JSON.stringify(doc)), Error, `${field} ${value}`);
  }
  for (const [field, value] of [['kitchenShelfBackGapMm', 51], ['kitchenShelfFrontInsetMm', 2.5], ['kitchenShelfSideGapMm', 11]] as const) {
    const doc = JSON.parse(unitJson);
    doc.wardrobes[0].construction[field] = value;
    assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(JSON.stringify(doc)), Error, `${field} ${value}`);
  }
});

/** verifyPiece and the assembly gate on a piece with `key` at `value`. */
function builds(design: EditorDesign, key: Key, value: number) {
  const next = assign(design, key, value);
  assert.equal(param(PLATFORM_STUDIO, next, key), value, `${key} ${value}`);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(next), 1)!).map(f => f.what), [], `${key} ${value}: verifyPiece`);
  assert.deepEqual(assemblyGate(inspect(PLATFORM_STUDIO, alone(next), { profiles: [] }).evaluation, 1).blockers, [], `${key} ${value}: the gate is open`);
}

test('interior · both ends of the rail ranges build on a wardrobe with a short and a long hang behind hinged doors', () => {
  // The handoff's 100 cm piece for every end but the deepest hanging depth. At 600 mm its 58 cm of clear depth is short,
  // so the rails must face front, which needs 55 cm bays: the same piece 120 cm wide (57.3 cm bays) proves that end.
  const wide = () => Object.assign(railsBehindDoors(createEditorState(platformPort)), { w: 120 });
  for (const key of RAIL_KEYS) {
    const { min, max } = parameter(key).platform;
    for (const value of [min, max]) builds(key === 'minHangingDepth' && value === max ? wide() : railsBehindDoors(createEditorState(platformPort)), key, value);
  }
  const facing = (d: EditorDesign) => d.secs.slice(0, 2).map(bay => bay.map(it => !!it.front));
  const deep = assign(wide(), 'minHangingDepth', 600);
  assert.deepEqual(facing(deep), [[true], [true]], '120 cm: the rails face front at 600 mm');
  assert.deepEqual(facing(assign(deep, 'minHangingDepth', 530)), [[false], [false]], 'and side-facing again at 530 mm');
  // On the 100 cm piece (47.3 cm bays) they stay side-facing at 600 mm: the manufacturing check reports them.
  assert.deepEqual(facing(assign(railsBehindDoors(createEditorState(platformPort)), 'minHangingDepth', 600)), [[false], [false]], '100 cm: side-facing');
});

test('interior · both ends of the shelf insets build on the default base and tall units', () => {
  for (const unit of ['base', 'tall']) for (const key of SHELF_KEYS) {
    const { min, max } = parameter(key).platform;
    for (const value of [min, max]) builds(kitchen(unit), key, value);
  }
});
