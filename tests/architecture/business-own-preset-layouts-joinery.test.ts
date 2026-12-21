import { pageCatalogOf } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appCatalog, appSpecOffer } from '../../src/app/audience';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createEditorState } from '../../src/application/projects/editor-state';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { piecePreset, presetChoice } from '../../src/domain/furniture/piece-presets';
import { withPresetLayout } from '../../src/domain/furniture/preset-layout';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { resolveMaterials } from '../../src/domain/materials/configured-materials';
import { createProject } from '../../src/domain/project/project';
import { starterDesignFromUrl } from '../../src/domain/project/starter-design';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());
const installedPort = () => catalogPort(testCatalog);

/** B74 with joinery installed: its Oak chest carries a layout of four drawers with open fronts. Every path that makes a
 * new one opens it with them, at its own size; it builds; the layout is applied once (D3), so a saved one keeps its
 * drawers after joinery retires the preset (own file: it installs a catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const testPage = pageCatalogOf({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: '/businesses/joinery/' }), testCatalog = testPage.catalog;
const testKnown = studioContext(testCatalog);
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: testKnown });

const OAK = 'b:joinery:oak-chest';
const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: installedPort() }) };
};
const drawersOf = (state: EditorState) => state.secs.slice(0, state.n).flat().filter(item => item.k === 'drawer');
const fourDrawers = (state: EditorState, w = 100) => {
  assert.equal(state.piecePreset, OAK);
  assert.equal(state.w, w);
  assert.equal(state.n, 1, 'one bay');
  assert.equal(drawersOf(state).length, 4, 'four drawers');
  assert.equal(state.secs.slice(0, state.n).flat().length, 4, 'nothing else');
  assert.equal(state.doors, 'none', 'open: no doors');
};
const builds = (state: EditorState) => {
  const made = makePiece(testKnown, alone(state), 1);
  assert.ok(made, 'Make takes it down');
  assert.deepEqual(verifyPiece(testKnown, made).map(d => d.kind + ': ' + d.what), []);
};

test('joinery own preset layouts · a new Oak chest from createEditorState is 100 cm wide with four drawers, and builds', () => {
  const state = createEditorState(installedPort(), OAK);
  fourDrawers(state);
  builds(state);
  const ys = drawersOf(state).map(item => item.y ?? 0);
  assert.deepEqual(ys, [...ys].sort((a, b) => a - b), 'stacked from the bottom');
});

test('joinery own preset layouts · Add furniture makes an Oak chest with its four drawers, a platform chest built as its preset builds it', () => {
  const { commands } = room();
  const oak = commands.addCabinet(false, 'regular', undefined, presetChoice(testKnown, OAK))!;
  fourDrawers(oak.state);
  builds(oak.state);
  const chest = commands.addCabinet(false, 'regular', undefined, presetChoice(testKnown, 'chest'))!;
  // C5: the platform chest comes built, its four overlay drawers.
  assert.deepEqual(chest.state.secs.flat().map(item => item.k), ['drawer', 'drawer', 'drawer', 'drawer'], 'the platform chest comes built');
});

test('joinery own preset layouts · a starter link opens an Oak chest with its four drawers', () => {
  const starter = starterDesignFromUrl(new URL(`https://example.test/editor/?starter=piece&preset=${OAK}`), furnitureOffer(appCatalog(testPage)));
  const project = buildStarterDesign(starter!, 'oak-starter', appSpecOffer(testPage))!;
  fourDrawers(projectToScene(project)!.wardrobes[0]!.state);
});

test('joinery own preset layouts · reset lays the drawers out again, at the size the piece keeps', () => {
  const { scene, commands } = room();
  const oak = commands.addCabinet(false, 'regular', undefined, presetChoice(testKnown, OAK))!;
  oak.state.secs[0] = [];
  assert.equal(commands.resetCabinet(), true);
  fourDrawers(scene.wardrobes[0]!.state);
  commands.setCabinetSize('w', 110);
  oak.state.secs[0] = [];
  assert.equal(commands.resetCabinet(), true);
  fourDrawers(scene.wardrobes[0]!.state, 110);
  builds(scene.wardrobes[0]!.state);
});

test('joinery own preset layouts · reset is refused with the reason where the layout does not fit the size kept', () => {
  const said: string[] = [], scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: installedPort(), report: message => said.push(message) });
  const oak = commands.addCabinet(false, 'regular', undefined, presetChoice(testKnown, OAK))!;
  // Lower than four drawers stack: the chest's least height is under four of the smallest drawers.
  oak.state.h = 60;
  oak.state.secs[0] = [];
  assert.equal(commands.resetCabinet(), false);
  assert.match(said.at(-1) ?? '', /oak chest opens with a layout that does not fit 100 × 60 × 45 cm/);
  assert.deepEqual(oak.state.secs[0], [], 'left as it was');
});

test('joinery own preset layouts · D3: a saved Oak chest reopens with its drawers, unchanged after joinery retires it', () => {
  const { scene, commands } = room();
  commands.addCabinet(false, 'regular', undefined, presetChoice(testKnown, OAK));
  const before = structuredClone(scene.wardrobes[0]!.state);
  const saved = createProjectCodec({ studioCtx: studioContext(testCatalog) }).serializeProject(sceneToProject(createProject('p', 'Oak'), scene));
  const reopened = createEditorMapper({ studioCtx: testKnown }).projectToScene(createProjectCodec({ studioCtx: studioContext(testCatalog) }).deserializeProject(saved))!.wardrobes[0]!.state;
  fourDrawers(reopened);
  // The next joinery version changes nothing but retires the Oak chest.
  const profile = JSON.parse(text) as { collections: Record<string, { retired?: string[] }> };
  profile.collections['piece-presets']!.retired = [OAK];
  const retired = resolveCatalog(deserializeBusinessProfile(JSON.stringify(profile)), { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(retired.ok, JSON.stringify(retired.ok || retired.problems));
  // The page opened under that version reads and builds with its catalog.
  const retiredKnown = studioContext(retired.catalog);
  const { projectToScene } = createEditorMapper({ studioCtx: retiredKnown });
  const opened = projectToScene(createProjectCodec({ studioCtx: studioContext(retired.catalog) }).deserializeProject(saved))!.wardrobes[0]!.state;
  fourDrawers(opened);
  assert.deepEqual(opened.secs, reopened.secs, 'the same drawers');
  assert.deepEqual(opened.secs.slice(0, opened.n), before.secs.slice(0, before.n), 'as made');
  builds(opened);
});

test('joinery own preset layouts · a front style and a handle are written as the stamp and the handle command write them', () => {
  const oak = piecePreset(testKnown, OAK)!, fresh = stampNewPiece({ ...createPresetDesign(testKnown, OAK)!, materials: resolveMaterials({}) }, installedPort().stamp, testKnown).design;
  const dressed = withPresetLayout(testKnown, fresh, { ...oak, layout: { fill: 'shelves', count: 2, front: 'pair' }, frontStyle: 'shaker', handle: 'knob' }, () => true, platformPort.offered('materials').map(entry => entry.item));
  assert.equal(resolveFronts(testKnown, dressed).style, 'shaker');
  assert.equal(resolveMaterials(dressed).handleKind, 'knob');
  assert.equal(dressed.doors, 'hinged', 'a pair of doors hung');
  assert.equal(dressed.secs[0]!.filter(item => item.k === 'shelf').length, 2);
  assert.throws(() => withPresetLayout(testKnown, fresh, { ...oak, handle: 'no-such-handle' }, () => true, platformPort.offered('materials').map(entry => entry.item)), /handle "no-such-handle"/);
  assert.throws(() => withPresetLayout(testKnown, fresh, { ...oak, layout: { fill: 'drawers', count: 40, front: 'open' } }, () => true, platformPort.offered('materials').map(entry => entry.item)), /layout does not fit a new one/);
});
