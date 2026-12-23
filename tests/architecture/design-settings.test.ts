// Every setting of a piece's design is described once (domain/design/design-settings.ts), and saving, opening, drawing again
// and the Changes tab follow that description. A setting added to `EditorDesign` needs an entry there and a sample here, or
// neither compiles; these tests then hold it to what its entry says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { DESIGN_SETTINGS, drawnSettings, savedAsIs, toldChanges, type DesignSetting } from '../../src/domain/design/design-settings';
import { diffScenes } from '../../src/domain/engine/scene-diff';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createProject } from '../../src/domain/project/project';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { sceneGeometryFingerprint, wardrobeDesignFingerprint } from '../../src/presentation/viewport/cabinet-build-cache.js';

const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
type Setting = keyof EditorDesign;
const KEYS = Object.keys(DESIGN_SETTINGS) as Setting[];
const entry = (key: Setting): DesignSetting => DESIGN_SETTINGS[key];

const wardrobe = (): EditorState => createEditorState(PLATFORM_STUDIO);
const kitchen = (unit: 'base' | 'tall' = 'base'): EditorState => ({ ...wardrobe(), ...createKitchenDesign(PLATFORM_STUDIO, unit) });
const sceneOf = (state: EditorState): EditorScene =>
  ({ wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 });
const inputOf = (scene: EditorScene) =>
  ({ pieces: scene.wardrobes.map(({ state, ...at }) => ({ ...at, design: state })) });

/** A piece and the same piece with one setting changed to another value a person could give it. */
const SAMPLES: { readonly [K in Setting]-?: readonly [piece: () => EditorState, value: (design: EditorState) => EditorDesign[K]] } = {
  construction: [wardrobe, () => ({ joints: 'dowel', back: 'grooved', wallStripOverMm: 20 })],
  plinthHeight: [kitchen, () => 12],
  plinthSetback: [kitchen, () => 5],
  stands: [wardrobe, () => 'floor'],
  drawerFronts: [wardrobe, () => 'overlay'],
  frontThickness: [kitchen, () => 2.2],
  worktopThickness: [kitchen, () => 2.8],
  hobKind: [kitchen, () => 'gas'],
  cornerStrip: [kitchen, () => 6],
  leftPanelThickness: [kitchen, () => 2.5],
  rightPanelThickness: [kitchen, () => 2.5],
  endPanelThickness: [kitchen, () => 2.5],
  endPanelSides: [kitchen, () => [1]],
  fridgeSplit: [() => kitchen('tall'), () => 90],
  ventilationWidth: [kitchen, () => 20],
  ventilationHeight: [kitchen, () => 5],
  materials: [wardrobe, d => ({ ...d.materials!, frontDecorId: d.materials!.frontDecorId === 'egger-w1000' ? 'egger-h1180' : 'egger-w1000' })],
  w: [wardrobe, d => d.w + 10],
  h: [wardrobe, d => d.h - 10],
  d: [wardrobe, d => d.d + 5],
  n: [wardrobe, d => d.n + 1],
  wt: [wardrobe, d => d.wt.map((width, i) => i ? width : width + 20)],
  secs: [wardrobe, d => d.secs.map((bay, i) => i ? bay : [{ k: 'shelf', h: 30 }])],
  dividers: [wardrobe, () => [{ i: 0, orientation: 'horizontal', x0: 0, x1: 30, y: 100 }]],
  openFloors: [wardrobe, () => [0]],
  wallStrips: [wardrobe, () => ({ left: 5 })],
  fin: [wardrobe, d => d.fin === 'Oak' ? 'White' : 'Oak'],
  doors: [wardrobe, d => d.doors === 'glass' ? 'hinged' : 'glass'],
  fronts: [wardrobe, d => ({ ...d.fronts, style: 'shaker' })],
  doorHang: [wardrobe, () => 'left'],
  profile: [wardrobe, d => ({ ...d.profile, longDrop: d.profile.longDrop - 10 })],
  proposal: [wardrobe, () => ({ title: 'Balanced', summary: 'Even bays' })],
  reachLine: [wardrobe, () => true],
  shape: [wardrobe, d => ({ template: 'custom', top: [{ x: 0, y: d.h - 60 }, { x: 1, y: d.h }] })],
  corners: [wardrobe, () => ({ topLeft: true })],
  // The save format takes a unit only with its product, so the piece without it has everything else of a kitchen unit.
  product: [() => { const { product: _, ...rest } = kitchen(); return rest; }, () => 'kitchen'],
  unit: [kitchen, () => 'upper'],
  unitType: [kitchen, () => 'b:studio:base-60'],
  piecePreset: [wardrobe, () => 'bookcase'],
};
const changed = (key: Setting): readonly [EditorState, EditorState] => {
  const [piece, value] = SAMPLES[key], before = piece();
  return [before, { ...piece(), [key]: value(piece()) }];
};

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
    assert.deepEqual(was.map((text, i) => text !== is[i]), [entry(key).drawn, entry(key).drawn], key);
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
