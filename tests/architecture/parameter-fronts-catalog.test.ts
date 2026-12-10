import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCabinetBoardDecor } from '../../src/application/commands/board-finish-command';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorModel } from '../../src/application/projects/editor-model';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { checkParameterChoice } from '../../src/domain/catalog/business-profile';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { parameter, parameterRange } from '../../src/domain/construction/parameters';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { applyBoardMaterial } from '../../src/domain/make/board-stock-selection';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { getDecor } from '../../src/domain/materials/decor-catalog';
import { doorThickness } from '../../src/domain/wardrobe/door-layout';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { hingeFor, resolveHinge } from '../../src/domain/wardrobe/hinges';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { alone } from './rule-fixtures';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());
const installedPort = () => catalogPort(activeCatalog());

/** B13 with the joinery sample studio installed (one catalog per process): front stock, finish choice, own thick hinge. */

const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
installCatalog({ business: 'joinery', profile, assets: '/businesses/joinery/' });

const OAK = 'b:joinery:oak', OAK_22 = 'b:joinery:oak-22', GLASS = 'agc-glass-planibel-grey-float';
const offered = () => activeCatalog().collections.get('materials').offered.map(entry => entry.item);
const near = (a: number | undefined, b: number, what: string) => assert.ok(a !== undefined && Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`);
const stampedKitchen = () => {
  const { design, skipped } = stampNewPiece(createKitchenDesign('base'), installedPort().stamp);
  assert.ok(!skipped.some(s => s.key === 'frontThickness'), JSON.stringify(skipped));
  return design;
};
const joineryWardrobe = (): EditorState => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const wardrobe = createSceneCommands(() => scene, { catalog: installedPort() }).addCabinet();
  assert.ok(wardrobe);
  wardrobe.state.doors = 'hinged';
  return wardrobe.state;
};

test('fronts · joinery stamps a kitchen with its 22 mm oak fronts and a wardrobe with its 18 mm fronts', () => {
  const kitchen = stampedKitchen();
  assert.equal(kitchen.materials?.frontDecorId, OAK_22);
  near(kitchen.frontThickness, 2.2, 'kitchen fronts');
  assert.ok(kitchen.construction?.stockBacked?.includes('front'), 'cut from the front stock');
  assert.equal(kitchen.construction?.panelThicknessMm, undefined, 'the carcass keeps its own construction');
  near(doorThickness(kitchen), 2.2, 'its doors');

  const wardrobe = joineryWardrobe();
  assert.equal(wardrobe.materials?.frontDecorId, 'egger-h3170-st12');
  near(wardrobe.frontThickness, 1.8, 'wardrobe fronts');
  assert.ok(wardrobe.construction?.stockBacked?.includes('front'));
  assert.deepEqual(verifyPiece(makePiece(alone(wardrobe), 1)!).map(f => f.what), []);
});

test('fronts · the joinery profile needs its wardrobe default: a new wardrobe starts at 1.6 cm', () => {
  const choice = profile.parameters?.['frontThickness'];
  assert.ok(choice);
  assert.deepEqual(checkParameterChoice(parameter('frontThickness'), choice), []);
  const { wardrobe: _wardrobe, ...kitchenOnly } = choice.defaults ?? {};
  assert.ok(checkParameterChoice(parameter('frontThickness'), { ...choice, defaults: kitchenOnly })
    .some(problem => problem.path === 'defaults.wardrobe' && /starts at 1\.6/.test(problem.message)));
});

test('fronts · choosing an 18 mm front for stock-backed 22 mm kitchen fronts sets them to 18 mm', () => {
  const kitchen = { ...createEditorState(installedPort()), ...stampedKitchen() } as EditorState;
  const chosen = resolveCabinetBoardDecor(kitchen, 'fronts', OAK, catalogPort(activeCatalog()), catalogPort(activeCatalog()).limits);
  assert.ok(chosen.ok, chosen.ok ? '' : chosen.message);
  assert.equal(chosen.state.materials?.frontDecorId, OAK);
  near(chosen.state.frontThickness, 1.8, 'the fronts follow their stock');
  assert.ok(chosen.state.construction?.stockBacked?.includes('front'), 'and stay stock-backed');
});

test('fronts · glass drops the front role and keeps its own thickness', () => {
  const kitchen = stampedKitchen();
  const glass = applyBoardMaterial(kitchen, 'fronts', GLASS, [...offered(), getDecor(GLASS)]);
  assert.ok(glass.ok);
  assert.ok(!glass.value.construction?.stockBacked?.includes('front'), 'the role goes');
  near(doorThickness(glass.value), getDecor(GLASS).thicknessMm / 10, 'the leaves are the glass');
});

test('fronts · a front stock outside the hinges’ range is refused with the limit', () => {
  const kitchen = stampedKitchen(), thick = { ...getDecor(OAK), id: 'b:joinery:oak-30', thicknessMm: 30 };
  const refused = applyBoardMaterial(kitchen, 'fronts', thick.id, [...offered(), thick]);
  assert.equal(refused.ok, false);
  assert.match(refused.ok ? '' : refused.message, /frontThickness 30 mm is outside 16–28 mm/);
});

test('fronts · an own thick-door hinge sets its own threshold, and its range joins the hinge below it', () => {
  const wardrobe = joineryWardrobe();
  const own = { ...wardrobe, fronts: { ...wardrobe.fronts, hinges: { ...wardrobe.fronts?.hinges, thick: 'b:joinery:thick-23' } } } as EditorDesign;
  const at = (cm: number) => parameter('frontThickness').assign!(own, cm) as EditorDesign;
  const leaves = (design: EditorDesign) => piecefronts(design).fronts.filter(f => f.opens === 'side' && !f.label);
  assert.ok(leaves(at(2.3)).every(f => hingeFor(f, at(2.3), false) === 'thick' && resolveHinge(f, at(2.3), false).key === 'b:joinery:thick-23'),
    '23 mm doors hang on the studio’s thick-door hinge');
  assert.ok(leaves(at(2.2)).every(f => resolveHinge(f, at(2.2), false).key === 'b:joinery:blum-110'), '22 mm doors on its 110°');
  const range = parameterRange(own, 'frontThickness');
  assert.deepEqual([range.min, range.max], [1.6, 2.8], 'blum-110 from 16 mm joined to the thick hinge’s 28');
  assert.equal(range.limitedBy?.max, 'Atelier thick door 95°');
  assert.deepEqual(verifyPiece(makePiece(alone(at(2.4)), 1)!).map(f => f.what), []);

  const platform = parameterRange(wardrobe, 'frontThickness');
  assert.deepEqual([platform.min, platform.max], [1.6, 2.2], 'with the platform’s 26 mm thick hinge the two do not meet: blum-110’s 22 mm');
});

test('fronts · an own thick-door hinge follows the same order: pull-outs and walls first', () => {
  const wardrobe = joineryWardrobe();
  const own = { ...wardrobe, fronts: { ...wardrobe.fronts, hinges: { ...wardrobe.fronts?.hinges, thick: 'b:joinery:thick-23' } } } as EditorDesign;
  const at = (design: EditorDesign, cm: number) => parameter('frontThickness').assign!(design, cm) as EditorDesign;
  const leaves = (design: EditorDesign) => piecefronts(design).fronts.filter(f => f.opens === 'side' && !f.label);
  const withBasket = at({ ...own, secs: own.secs.map((items, bay) => bay === 0 ? [{ k: 'basket', y: 32, h: 20 }] : items) as never }, 2.4);
  assert.ok(leaves(withBasket).length);
  assert.ok(leaves(withBasket).every(f => hingeFor(f, withBasket, false) === 'zero'), 'over the basket: zero protrusion, not thick-23');

  const plain = at(own, 2.4), [first] = leaves(plain);
  assert.ok(first);
  assert.equal(resolveHinge(first, plain, false).key, 'b:joinery:thick-23', 'in open floor: the studio’s thick hinge');
  assert.equal(hingeFor({ ...first, hinge: 'left', x0: 0 }, plain, false, { left: 2, right: 2 }), 'wide', 'at a wall: wide');
  assert.deepEqual(verifyPiece(makePiece(alone(withBasket), 1)!).map(f => f.what), []);
});

test('fronts · stock-backed kitchen fronts keep their stock when the kitchen field changes them', () => {
  const model = createEditorModel(installedPort(), { wardrobes: [{ id: 1, name: 'Unit', x: 0, y: 0, z: 0, angle: 0,
    state: { ...createEditorState(installedPort()), ...stampedKitchen() } }], activeWardrobe: 1, nextWardrobeId: 2 } as EditorScene);
  const messages: string[] = [];
  const commands = createSceneCommands(() => model.scene, { report: m => messages.push(m), catalog: catalogPort(activeCatalog()) });
  assert.equal(commands.setKitchenConstruction('frontThickness', 1.9), true);
  assert.equal(model.scene.wardrobes[0]!.state.materials?.frontDecorId, 'b:joinery:oak-19', 'the 19 mm board of the same oak');
  assert.equal(commands.setKitchenConstruction('frontThickness', 2.0), false, 'no 20 mm oak');
  assert.match(messages.at(-1) ?? '', /not offered in 20 mm/);
});

test('fronts · the kitchen field reads the materials its catalog port offers, not the installed catalog', () => {
  const model = createEditorModel(installedPort(), { wardrobes: [{ id: 1, name: 'Unit', x: 0, y: 0, z: 0, angle: 0,
    state: { ...createEditorState(installedPort()), ...stampedKitchen() } }], activeWardrobe: 1, nextWardrobeId: 2 } as EditorScene);
  const state = () => model.scene.wardrobes[0]!.state;
  const studio = createSceneCommands(() => model.scene, { catalog: catalogPort(activeCatalog()) });
  assert.equal(studio.setKitchenConstruction('frontThickness', 1.9), true);
  assert.equal(state().materials?.frontDecorId, 'b:joinery:oak-19');

  const messages: string[] = [];
  const platform = createSceneCommands(() => model.scene, { report: m => messages.push(m), catalog: platformPort });
  assert.equal(platform.setKitchenConstruction('frontThickness', 2.2), false, 'the platform offers no 22 mm of this oak');
  assert.match(messages.at(-1) ?? '', /oak-19 is not offered for fronts/);
  assert.equal(state().materials?.frontDecorId, 'b:joinery:oak-19', 'unchanged');

  assert.equal(studio.setKitchenConstruction('frontThickness', 2.2), true);
  assert.equal(state().materials?.frontDecorId, OAK_22, 'the studio’s port offers oak-22');
});
