import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { param, parameter, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { pieceConstruction } from '../../src/setup/domain/construction/piece-construction';
import { frontRevealChoices } from '../../src/catalogue/domain/construction/front-reveal-choices';
import { hasFronts } from '../../src/catalogue/domain/make/board-values';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { isDefaultConstruction } from '../../src/design/domain/make/make-construction';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { frontRevealMmOf, handleHeightOf, innerFrontFit } from '../../src/furniture/domain/wardrobe/front-values';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { assemblyGate } from '../../src/checks/domain/assembly-gate';
import { inspect } from '../../src/checks/domain/inspect';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { drawersBehindDoors } from './inner-front-probe';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** B49: the reveal, a drawer's own front behind the doors and the door handle's height as parameters
 * (make/front-parameters.ts), read through the piece (front-values.ts). */

const KEYS = ['frontReveal', 'innerFrontGap', 'innerFrontReveal', 'innerFrontSideGap', 'handleHeight'] as const;
const kitchen = () => Object.assign(createEditorState(platformPort), createKitchenDesign(PLATFORM_STUDIO, 'base')) as EditorDesign;
const scene = (state: EditorDesign): EditorScene =>
  ({ wardrobes: [{ id: 1, name: 'P', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
const save = (state: EditorDesign) => createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), scene(state)));
const reopen = (json: string) => projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(json))!.wardrobes[0]!.state;
const assign = (design: EditorDesign, key: typeof KEYS[number], value: number) => {
  const next = parameter(key).assign!(design, value, PLATFORM_STUDIO);
  assert.ok(next, `${key} ${value}`);
  return next as EditorDesign;
};

test('front fit · the platform ranges on the default wardrobe, every one a saved setting without a field', () => {
  const wardrobe = createEditorState(platformPort);
  assert.deepEqual(Object.fromEntries(KEYS.map(key => [key, parameterRange(PLATFORM_STUDIO, wardrobe, key)])), {
    frontReveal: { min: 2, max: 4 }, innerFrontGap: { min: 1, max: 10 }, innerFrontReveal: { min: 2, max: 6 },
    innerFrontSideGap: { min: 1, max: 5 }, handleHeight: { min: 800, max: 1200 },
  });
  assert.equal(parameter('handleHeight').platform.step, 10);
  for (const key of KEYS) {
    const p = parameter(key);
    assert.equal(p.unit, 'mm', key);
    assert.equal(p.field, false, key);
    assert.deepEqual(p.levels, ['business', 'piece'], key);
  }
  const construction = pieceConstruction(PLATFORM_STUDIO, wardrobe);
  assert.deepEqual(KEYS.map(key => construction[key]), [2, 3, 3, 2, 1000], 'today\'s values');
});

test('front fit · a kitchen unit has a reveal (3 mm), and no inner front or handle height setting', () => {
  const unit = kitchen();
  assert.equal(param(PLATFORM_STUDIO, unit, 'frontReveal'), 3);
  for (const key of KEYS.slice(1)) {
    assert.equal(parameter(key).appliesTo(unit, PLATFORM_STUDIO), false, key);
    assert.equal(parameter(key).assign!(unit, parameter(key).platform.min, PLATFORM_STUDIO), null, key);
  }
  assert.equal(frontRevealMmOf(assign(unit, 'frontReveal', 2)), 2);
});

test('front fit · assign writes the piece, constructionOf keeps whole millimetres on the steps', () => {
  let design: EditorDesign = createEditorState(platformPort);
  design = assign(design, 'innerFrontGap', 5);
  design = assign(design, 'innerFrontReveal', 4);
  design = assign(design, 'innerFrontSideGap', 1);
  design = assign(design, 'handleHeight', 900);
  design = assign(design, 'frontReveal', 3);
  assert.deepEqual(innerFrontFit(design), { gap: .5, reveal: .4, side: .1 });
  assert.equal(handleHeightOf(design), 90);
  assert.equal(design.fronts?.reveal, 3);
  assert.deepEqual(KEYS.map(key => param(PLATFORM_STUDIO, design, key)), [3, 5, 4, 1, 900]);
  assert.equal(isDefaultConstruction(constructionOf(design)), false);
  const odd = constructionOf({ construction: { innerFrontGapMm: 11, innerFrontRevealMm: 2.5, innerFrontSideGapMm: 0, handleHeightMm: 905 } });
  assert.deepEqual([odd.innerFrontGapMm, odd.innerFrontRevealMm, odd.innerFrontSideGapMm, odd.handleHeightMm], [undefined, undefined, undefined, undefined]);
  assert.equal(isDefaultConstruction(odd), true);
});

test('front fit · the four construction values save and reopen; the codec refuses values off the range or step', () => {
  const state = createEditorState(platformPort);
  state.construction = { ...constructionOf(state), innerFrontGapMm: 4, innerFrontRevealMm: 5, innerFrontSideGapMm: 3, handleHeightMm: 1150 };
  const json = save(state), back = reopen(json);
  assert.deepEqual(innerFrontFit(back), { gap: .4, reveal: .5, side: .3 });
  assert.equal(handleHeightOf(back), 115);
  assert.equal(save(back), json, 'stable after a second save');
  for (const [field, value] of [['handleHeightMm', 1155], ['handleHeightMm', 1210], ['innerFrontGapMm', 0], ['innerFrontRevealMm', 3.5]] as const) {
    const doc = JSON.parse(json);
    doc.wardrobes[0].construction[field] = value;
    assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(JSON.stringify(doc)), Error, `${field} ${value}`);
  }
});

test('front fit · both ends of every inner front range and of the handle height build: verifyPiece [] and the gate open', () => {
  for (const key of KEYS.slice(1)) {
    const { min, max } = parameter(key).platform;
    for (const value of [min, max]) {
      const design = assign(drawersBehindDoors(createEditorState(platformPort)), key, value);
      assert.equal(param(PLATFORM_STUDIO, design, key), value, `${key} ${value}`);
      const made = makePiece(PLATFORM_STUDIO, alone(design), 1)!;
      assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made).map(f => f.what), [], `${key} ${value}: verifyPiece`);
      assert.deepEqual(assemblyGate(inspect(PLATFORM_STUDIO, alone(design), { profiles: [] }).evaluation, 1).blockers, [], `${key} ${value}: the gate is open`);
    }
  }
  const low = assign(drawersBehindDoors(createEditorState(platformPort)), 'handleHeight', 900);
  const doors = makePiece(PLATFORM_STUDIO, alone(low), 1)!.fittings.filter(f => f.kind === 'handle' && f.at[1] > 60);
  assert.ok(doors.length > 0);
  assert.deepEqual([...new Set(doors.map(f => f.at[1]))], [90], 'a full-height door\'s handle is at 90 cm (100 before)');
});

test('front fit · the reveal choices are the range\'s steps; the reveal reaches an old whole-piece stock, the thickness does not', () => {
  assert.deepEqual(frontRevealChoices(PLATFORM_STUDIO, createEditorState(platformPort), platformPort.limits), [2, 3, 4]);
  assert.deepEqual(frontRevealChoices(PLATFORM_STUDIO, kitchen(), platformPort.limits), [2, 3, 4]);
  const legacy = createEditorState(platformPort);
  legacy.construction = { joints: 'confirmat', back: 'nailed', panelThicknessMm: 24 };
  assert.equal(hasFronts(PLATFORM_STUDIO, legacy, { legacy: true }), true);
  assert.equal(hasFronts(PLATFORM_STUDIO, legacy, { legacy: false }), false);
  assert.equal(parameter('frontReveal').appliesTo(legacy, PLATFORM_STUDIO), true);
  assert.equal(parameter('frontThickness').appliesTo(legacy, PLATFORM_STUDIO), false);
  assert.equal(hasFronts(PLATFORM_STUDIO, kitchen(), { legacy: false }), true);
});
