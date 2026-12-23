// Every setting of a piece's design is described once (design/domain/design-settings.ts), and saving, opening, drawing again
// and the Changes tab follow that description. A setting added to `EditorDesign` needs an entry there and a sample
// (helpers/design-setting-samples.ts), or neither compiles; these tests then hold it to what its entry says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLES, SETTINGS as KEYS, type Setting, changed, kitchen, wardrobe } from '../helpers/design-setting-samples';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { DESIGN_SETTINGS, designKey, drawnSettings, savedAsIs, toldChanges, type DesignSetting } from '../../src/design/domain/design-settings';
import { diffScenes } from '../../src/checks/domain/scene-diff';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { EditorScene, EditorState } from '../../src/editing/application/projects/editor-scene';
import { sceneKey } from '../../src/editing/application/projects/scene-key';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { sceneGeometryFingerprint, wardrobeDesignFingerprint } from '../../src/view-3d/presentation/cabinet-build-cache.js';

const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
const entry = (key: Setting): DesignSetting => DESIGN_SETTINGS[key];

const sceneOf = (state: EditorState): EditorScene =>
  ({ wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 });
const inputOf = (scene: EditorScene) =>
  ({ pieces: scene.wardrobes.map(({ state, ...at }) => ({ ...at, design: state })) });

test('a sample is another value, for every setting', () => {
  assert.deepEqual(Object.keys(SAMPLES).sort(), [...KEYS].sort());
  for (const key of KEYS) { const [before, after] = changed(key); assert.notDeepEqual(after[key], before[key], key); }
});

test('what is saved as it is leaves out what is not set and shares nothing with the design', () => {
  const saved = savedAsIs({ plinthHeight: 0, cornerStrip: undefined, wallStrips: { left: 5 }, endPanelSides: [1] });
  assert.deepEqual(saved, { plinthHeight: 0, wallStrips: { left: 5 }, endPanelSides: [1] });
  assert.ok(!('cornerStrip' in saved), 'a setting that is there but not set is not saved');
  assert.deepEqual(savedAsIs({ shape: null } as unknown as Parameters<typeof savedAsIs>[0]), {}, 'an empty value is not set either: the save format would refuse the whole design for it');
  const design = { wallStrips: { left: 5 }, construction: { joints: 'dowels', back: 'grooved', methods: { base: 'legs' } } as EditorDesign['construction'] };
  const copy = savedAsIs(design);
  assert.notEqual(copy.wallStrips, design.wallStrips);
  assert.notEqual(copy.construction, design.construction);
  assert.deepEqual(copy.construction, design.construction);
  assert.notEqual(copy.construction?.methods, design.construction?.methods);
});

test('every setting is there again after the design is saved and opened', () => {
  for (const key of KEYS) {
    const [, after] = changed(key), project = sceneToProject(createProject('p', 'P'), sceneOf(after));
    assert.deepEqual(projectToScene(project)!.wardrobes[0]!.state[key], after[key], key);
  }
});

test('the save format knows every setting saved as it is, and takes its value', () => {
  for (const key of KEYS.filter(k => entry(k).saved === 'as-is')) {
    const [, after] = changed(key), project = sceneToProject(createProject('p', 'P'), sceneOf(after));
    const opened = () => projectToScene(deserializeProject(serializeProject(project)))!.wardrobes[0]!.state[key];
    // The platform has no unit type of a business: the format knows the setting, and looks its value up in the catalog.
    if (key === 'unitType') assert.throws(opened, /Unknown kitchen-units id/);
    else assert.deepEqual(opened(), after[key], key);
  }
});

test('the 3D view builds a piece again when a setting it draws changes, and only then', () => {
  const keys = (state: EditorState) => [sceneGeometryFingerprint(sceneOf(state), {}, {}), wardrobeDesignFingerprint({ id: 1, state }, 1, {}, {})];
  for (const key of KEYS) {
    const [before, after] = changed(key), was = keys(before), is = keys(after);
    assert.deepEqual(was.map((text, i) => text !== is[i]), [!!entry(key).drawn, !!entry(key).drawn], key);
  }
  // Named here as well: a setting that is drawn and not marked so would leave an old picture on the screen.
  assert.deepEqual(KEYS.filter(key => !entry(key).drawn).sort(), ['piecePreset', 'proposal', 'reachLine', 'unitType']);
  assert.equal(drawnSettings(wardrobe()).length, KEYS.length - 4);
});

test('the Changes tab tells a change of every setting that is not left out on purpose', () => {
  for (const key of KEYS) {
    const [before, after] = changed(key), said = diffScenes(inputOf(sceneOf(before)), inputOf(sceneOf(after))), { told } = entry(key);
    if (typeof told === 'object' && 'silent' in told) assert.deepEqual(said, [], key);
    else if (typeof told === 'object') assert.deepEqual(said.map(c => [c.kind, c.text]), [[told.kind, `Piece: ${told.words} changed`]], key);
    else assert.ok(said.length, key);
  }
});

test('settings changed together are told once', () => {
  const before = kitchen(), after = { ...kitchen(), leftPanelThickness: 1.8, rightPanelThickness: 2.5 };
  assert.deepEqual(toldChanges(before, after), [{ kind: 'construction', words: 'end panels' }]);
});

test('a wardrobe put from its plinth on the floor is told in the Changes tab, and so is putting it back', () => {
  const scene = sceneOf(wardrobe()), commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO }), told = (choice: 'floor' | 'plinth') => {
    const before = structuredClone(scene);
    assert.ok(commands.setPieceStand(choice));
    return diffScenes(inputOf(before), inputOf(scene)).map(c => c.text);
  };
  assert.deepEqual(told('floor').filter(text => text.includes('stands')), ['Piece: how it stands changed']);
  assert.deepEqual(told('plinth').filter(text => text.includes('stands')), ['Piece: how it stands changed']);
});

test('a design written down changes with every setting, and not with what is chosen or shown open in it', () => {
  for (const key of KEYS) {
    const [before, after] = changed(key);
    assert.notEqual(designKey(before), designKey(after), key);
  }
  const state = wardrobe();
  assert.equal(designKey({ ...state, sel: 1, item: 2, divider: 0, space: { i: 0, y: 10 }, open: true } as unknown as EditorState), designKey(state));
});

test('a scene written down changes with everything in it but what is chosen or shown open in a piece', () => {
  const scene = { ...sceneOf(wardrobe()), maxReach: 200 }, [piece] = scene.wardrobes, key = sceneKey(scene);
  const other = [{ maxReach: 190 }, { activeWardrobe: 9 }, { studio: rectangleStudio(300, 300) },
    ...[{ x: 1 }, { y: 1 }, { z: 1 }, { angle: 1 }, { name: 'Other' }, { state: changed('w')[1] }].map(change => ({ wardrobes: [{ ...piece!, ...change }] }))];
  for (const change of other) assert.notEqual(sceneKey({ ...scene, ...change }), key, JSON.stringify(Object.keys(change)));
  assert.equal(sceneKey({ ...scene, wardrobes: [{ ...piece!, state: { ...piece!.state, sel: 1, item: 2, open: true } }] }), key);
});

test('the chosen piece is drawn again for everything that is chosen or shown in it', () => {
  const state = wardrobe(), key = (selection: object, interaction: object = {}, chosen: object = {}) =>
    wardrobeDesignFingerprint({ id: 1, state: { ...state, ...chosen } }, 1, { focusOn: true, ...selection }, interaction);
  const plain = key({});
  for (const selection of [{ focusOn: false }, { shapeEditing: true }, { showDimensions: true }, { placingDoors: true }, { editingSize: 'w' }, { deep: true }, { pillOn: true }, { leaf: { key: 'a' } }, { board: 'b' }]) {
    assert.notEqual(key(selection), plain, JSON.stringify(selection));
  }
  assert.notEqual(key({}, { moveMode: true }), plain);
  for (const chosen of [{ sel: 1 }, { item: 1 }, { divider: 0 }, { space: { i: 0 } }]) assert.notEqual(key({}, {}, chosen), plain, JSON.stringify(chosen));
});
