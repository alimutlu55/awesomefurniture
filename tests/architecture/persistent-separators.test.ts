import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenCover, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { automaticInstallationParts } from '../../src/layout/domain/kitchen/automatic-installation';
import { rememberEndPanels } from '../../src/layout/domain/kitchen/end-panels';
import { createInstallationReconciliation } from '../../src/layout/application/projects/installation-reconciliation';
import { createProject } from '../../src/design/domain/project/project';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { planLevelRows } from '../../src/documents/domain/plan-levels';
import { sceneGeometryFingerprint, wardrobeDesignFingerprint } from '../../src/view-3d/presentation/cabinet-build-cache.js';
import { handleless } from '../helpers/handleless';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { reconcileInstallation } = createInstallationReconciliation({ studioCtx: PLATFORM_STUDIO });
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

const cabinet = (id: number, x: number, unit: 'base' | 'tall' | 'upper' | 'end-panel' = 'base', extra = {}) => ({
  id, name: 'Cabinet ' + id, x, y: 0, z: 29, angle: 0,
  state: { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, unit), secs: [[], [], [], [], [], []],
    ...(unit === 'end-panel' ? {} : { leftPanelThickness: 1.8, rightPanelThickness: 1.8 }), ...extra }, chosen: nothingChosen(),
});
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-5, `${a} != ${b}`);
const sceneOf = (wardrobes: ReturnType<typeof cabinet>[]): EditorScene => ({ wardrobes, activeWardrobe: wardrobes[0]!.id, nextWardrobeId: 100 });
const inputOf = (s: EditorScene) => ({ ...(s.studio ? { studio: s.studio } : {}), pieces: s.wardrobes.map(p => ({ ...p, design: p.state })) });

function stackedJoint() {
  const floor = cabinet(1, -30), tall = cabinet(2, 31.8, 'tall', { h: 164 });
  const shallow = { ...cabinet(3, -30, 'upper', { w: 60, h: 117.4, d: 35 }), y: 152.6, z: 17.5 };
  const lower = { ...cabinet(4, 31.8, 'upper', { w: 60, h: 50.9, d: 58 }), y: 164 };
  const upper = { ...cabinet(5, 31.8, 'upper', { w: 60, h: 55, d: 58 }), y: 214.9 };
  return sceneOf([floor, tall, shallow, lower, upper]);
}

test('the shallow/tall/stacked junction becomes one continuous 18 mm separator with exact stock clearance', () => {
  const scene = stackedJoint(), before = structuredClone(scene.wardrobes);
  assert.equal(reconcileInstallation(scene), true);
  const part = automaticInstallationParts(PLATFORM_STUDIO, scene.wardrobes).find(p => 'sources' in p && p.sources.some(q => q.ownerId === 3 && q.side === 1))!;
  assert.ok(part && 'sources' in part);
  near(part.state.w, 1.8); near(part.state.h, 270); near(part.state.d, 58); near(part.x, .9);
  near(scene.wardrobes.find(p => p.id === 3)!.x, -30);
  near(scene.wardrobes.find(p => p.id === 4)!.x, 31.8);
  assert.deepEqual(scene.wardrobes.map(p => [p.state.w, p.state.h, p.state.d, p.state.fin]), before.map(p => [p.state.w, p.state.h, p.state.d, p.state.fin]));
  const validation = validateForManufacture(PLATFORM_STUDIO, inputOf(scene));
  assert.deepEqual(validation.findings.filter(f => f.severity === 'critical'), []);
  const pieces = placePieces(PLATFORM_STUDIO, inputOf(scene)), board = pieces.find(p => p.id === part.id)!;
  assert.deepEqual(pieceBoards(PLATFORM_STUDIO, board, pieces).map(p => p.cut), [{ length: 270, width: 58, thickness: 1.8 }]);
  const studio = { template: 'custom' as const, corners: [{ id: 'a', x: -200, z: -6 }, { id: 'b', x: 200, z: -6 }],
    walls: [{ id: 'wall', a: 'a', b: 'b', thickness: 12, height: 270 }], openings: [] };
  const upper = technicalDrawings(PLATFORM_STUDIO, { ...inputOf(scene), studio }).find(p => p.title === 'Upper furniture plan')!;
  assert.ok(upper.pieces?.some(p => p.mark === board.mark), 'a floor-to-top shared board also appears on the upper plan');
  assert.ok(upper.views.flatMap(v => v.items).filter(p => p.kind === 'dims' && p.dir.x === 1).every(p => p.kind === 'dims' && p.side === 1),
    'including a full-height panel must not add a floor-front chain containing only the uprights');
});

test('committed end boards stay present on add, precise moves, save/reopen and undo', () => {
  const model = createEditorModel(platform, sceneOf([cabinet(1, 0)])); let checkpoint = '';
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => { checkpoint = model.snapshot(); } });
  assert.equal(model.activeCabinet().state.leftPanelThickness, 1.8);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 1.8);
  const next = commands.addKitchenUnit('base', { beside: true })!;
  assert.ok(next); near(next.x, 61.8);
  assert.equal(commands.setKitchenConstruction('rightPanelThickness', 1.8), true);
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).length, 3, 'two outside ends and the retained separator');
  assert.equal(commands.setCabinetPose('x', 60), false, 'cannot push the cabinet through the existing separator');
  assert.equal(commands.setCabinetPose('x', 62.3), true); near(next.x, 62.3);
  assert.equal(commands.setCabinetPose('x', 61.9), true); near(next.x, 61.9);
  const document = sceneToProject(createProject('retain', 'Retained panels'), model.scene);
  const reopened = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(document)))!;
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, reopened.wardrobes).length, 3); near(reopened.wardrobes[1]!.x, 61.9);
  assert.deepEqual(reopened.wardrobes.map(p => [p.state.leftPanelThickness, p.state.rightPanelThickness]),
    model.scene.wardrobes.map(p => [p.state.leftPanelThickness, p.state.rightPanelThickness]));
  model.restore(checkpoint); assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).length, 3);
});

test('a separately added positive-id pane remains when another cabinet joins its side', () => {
  const pane = cabinet(2, 30.9, 'end-panel');
  const model = createEditorModel(platform, sceneOf([cabinet(1, 0), pane]));
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort }), added = commands.addKitchenUnit('base', { beside: true })!;
  assert.ok(added); near(added.x, 61.8);
  assert.equal(model.scene.wardrobes.filter(p => p.state.unit === 'end-panel').length, 1);
  assert.equal(model.scene.wardrobes.find(p => p.id === pane.id)!.state.w, 1.8);
  assert.deepEqual(validateForManufacture(PLATFORM_STUDIO, inputOf(model.scene)).findings.filter(f => f.severity === 'critical'), []);
});

test('dimension rows separate stacked levels and front depths instead of splitting a 600 mm width into 599 + 1', () => {
  const scene = stackedJoint(); assert.equal(reconcileInstallation(scene), true);
  const rows = planLevelRows(placePieces(PLATFORM_STUDIO, inputOf(scene)).filter(p => p.raised || p.id < 0));
  const ids = rows.map(row => row.filter(p => p.id > 0).map(p => p.id));
  assert.deepEqual(ids, [[3], [4], [5]]);
  for (const row of rows) for (const p of row.filter(p => p.id > 0)) near((p.hi - p.lo) * 10, 600);
});

test('custom stock and retained intent survive rotation; a real 1 mm clearance is not collapsed', () => {
  for (const angle of [0, 17, 90, 270]) {
    const a = cabinet(1, 0, 'base', { leftPanelThickness: 2.2, rightPanelThickness: 2.2 }), b = cabinet(2, 62.3, 'base', { leftPanelThickness: 0, rightPanelThickness: 2.2 });
    const rad = angle * Math.PI / 180;
    const boxes = [a, b].map(p => ({ ...p, x: Math.cos(rad) * p.x + Math.sin(rad) * p.z, z: -Math.sin(rad) * p.x + Math.cos(rad) * p.z, angle }));
    rememberEndPanels(PLATFORM_STUDIO, boxes); const scene = sceneOf(boxes), before = structuredClone(boxes);
    assert.equal(reconcileInstallation(scene), true);
    near(scene.wardrobes[1]!.x, before[1]!.x); near(scene.wardrobes[1]!.z, before[1]!.z);
    assert.equal(automaticInstallationParts(PLATFORM_STUDIO, scene.wardrobes).length, 3);
  }
});


test('two explicit separators of different heights become one full shared upright and preserve an actual panel entity', () => {
  const a = cabinet(2, 30.9, 'end-panel'), b = cabinet(3, 30.9, 'end-panel', { h: 164 });
  const scene = sceneOf([cabinet(1, 0), a, b, cabinet(4, 61.8, 'tall', { h: 164 })]);
  assert.equal(reconcileInstallation(scene), true);
  const panes = scene.wardrobes.filter(p => p.state.unit === 'end-panel');
  assert.equal(panes.length, 1); near(panes[0]!.state.w, 1.8); near(panes[0]!.state.h, 164);
  near(scene.wardrobes.find(p => p.id === 4)!.x, 61.8);
  assert.deepEqual(validateForManufacture(PLATFORM_STUDIO, inputOf(scene)).findings.filter(f => f.severity === 'critical'), []);
});


test('shared separator uses configured thicker stock when the joining cabinet has the default thickness', () => {
  const model = createEditorModel(platform, sceneOf([cabinet(1, 0, 'base', { leftPanelThickness: 2.2, rightPanelThickness: 2.2 })]));
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort }), next = commands.addKitchenUnit('base', { beside: true })!;
  assert.ok(next); near(next.x, 62.2);
  next.state.leftPanelThickness = 1.8; next.state.rightPanelThickness = 1.8;
  const parts = automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes);
  assert.equal(parts.length, 3);
  const common = parts.find(p => 'sources' in p && p.sources.length === 2)!;
  near(common.state.w, 2.2);
});

test('alignment and filling measure available space beyond the persistent separator stock', () => {
  const model = createEditorModel(platform, sceneOf([cabinet(1, 0), cabinet(2, 63)]));
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort }); model.select(2);
  near(commands.alignSnap(model.activeCabinet(), 6).x, 61.8);
  const fill = createEditorModel(platform, sceneOf([cabinet(1, 60), cabinet(2, 0), cabinet(3, 125)]));
  const filling = createSceneCommands(() => fill.scene, { studioCtx: platformPort });
  near(filling.fillableSpace(), 3.2); assert.equal(filling.fillSpace(), true);
  near(fill.activeCabinet().state.w, 63.2); near(filling.fillableSpace(), 0);
});

test('an imported cabinet overlapping a retained board is reported without moving any furniture', () => {
  const a = cabinet(1, 0, 'base', { endPanelSides: [1] }), b = cabinet(2, 60);
  const scene = sceneOf([a, b]); assert.equal(reconcileInstallation(scene), false);
  near(a.x, 0); near(b.x, 60); assert.ok(automaticInstallationParts(PLATFORM_STUDIO, scene.wardrobes).some(p => p.state.unit === 'end-panel'));
});


test('serialized transform noise is numerical contact while a real 1 mm overlap remains a clash', () => {
  const geometry = createCabinetGeometry(PLATFORM_STUDIO, () => []), a = cabinet(1, 0), b = cabinet(2, 60 - .000001);
  assert.equal(geometry.cabinetOverlaps(a, b), false);
  assert.equal(geometry.cabinetOverlaps(a, { ...b, x: 59.9 }), true);
});


test('an already-added explicit base-height separator grows for an adjoining taller cabinet instead of vanishing or duplicating', () => {
  const pane = cabinet(2, 30.9, 'end-panel'), model = createEditorModel(platform, sceneOf([cabinet(1, 0), pane]));
  const added = createSceneCommands(() => model.scene, { studioCtx: platformPort }).addKitchenUnit('tall', { beside: true })!;
  assert.ok(added); near(added.x, 61.8);
  const existing = model.scene.wardrobes.find(p => p.id === 2)!;
  near(existing.state.w, 1.8); near(existing.state.h, added.state.h);
  model.select(existing.id);
  assert.equal(createSceneCommands(() => model.scene, { studioCtx: platformPort }).setCabinetSize('h', 86), false, 'keep the complete attached side');
  assert.equal(model.scene.wardrobes.filter(p => p.state.unit === 'end-panel').length, 1);
  assert.deepEqual(validateForManufacture(PLATFORM_STUDIO, inputOf(model.scene)).findings.filter(f => f.severity === 'critical'), []);
});

test('configured thinner separator stock governs over unconfigured default and syncs across shared partners', () => {
  const model = createEditorModel(platform, sceneOf([cabinet(1, 0), cabinet(2, 61.8, 'base', { leftPanelThickness: undefined, endPanelSides: [-1, 1] as (-1 | 1)[] })]));
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort });
  assert.equal(commands.setKitchenConstruction('rightPanelThickness', 1.2), true);
  const shared12 = automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).find(p => 'sources' in p && p.sources.length === 2)!;
  near(shared12.state.w, 1.2);
  model.select(2);
  assert.equal(commands.setKitchenConstruction('leftPanelThickness', 1.5), true);
  const shared15 = automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).find(p => 'sources' in p && p.sources.length === 2)!;
  near(shared15.state.w, 1.5);
  near(model.scene.wardrobes[0]!.state.rightPanelThickness!, 1.5);
});

test('corner return suppresses retained end panels and alignment counts gross allowance once', () => {
  const blind = { ...cabinet(1, 0, 'base', { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner'), w: 102 }), z: 0 };
  const returning = { ...cabinet(2, 22, 'base', { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo'), w: 30, leftPanelThickness: 1.8, rightPanelThickness: 1.8, endPanelSides: [-1, 1] }), z: 51, angle: 270 };
  // Push-to-open fronts: with handles standing out of them a corner needs more than its 40 mm (cornerLeast).
  const model = createEditorModel(platform, sceneOf([blind, returning].map(p => ({ ...p, state: handleless(p.state) })))); model.select(2);
  const parts = automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).filter(p => p.ownerId === 2);
  assert.deepEqual(parts.map(p => [p.side, p.state.unit, p.state.w]), [[1, 'end-panel', 1.8], [-1, 'filler', 2.2]]);
  assert.equal(model.scene.wardrobes[1]!.state.leftPanelThickness, undefined);
  assert.equal(model.scene.wardrobes[1]!.state.rightPanelThickness, 1.8);
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort });
  near(commands.alignSnap(model.activeCabinet(), 6).z, 48);
  model.activeCabinet().z = 48;
  near(commands.fillableSpace(), 0);
});

test('cover units never generate automatic end panels and explicit upper panes do not expand through lower cabinets', () => {
  const base = cabinet(1, 0);
  const cover = cabinet(2, -40, 'base', { ...createKitchenCover(PLATFORM_STUDIO, base.state, 20), endPanelSides: [-1, 1] as (-1 | 1)[] });
  const model = createEditorModel(platform, sceneOf([cover, base]));
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).some(p => p.ownerId === 2), false);
  assert.equal(model.scene.wardrobes[0]!.state.endPanelSides, undefined);

  const lower = cabinet(1, 174.7, 'base', { w: 60, h: 88, d: 58 }); lower.z = 29;
  const tall = cabinet(2, 234.7, 'tall', { w: 60, h: 261.2, d: 58 }); tall.z = 29;
  const upperPane = cabinet(3, 203.8, 'end-panel', { w: 1.8, h: 111.2, d: 35 }); upperPane.y = 150; upperPane.z = 17.5;
  const scene = sceneOf([lower, tall, upperPane]);
  assert.equal(validateForManufacture(PLATFORM_STUDIO, inputOf(scene)).findings.some(f => f.id.startsWith('clash:')), false);
});

test('multi-cabinet arrayKitchenUnit reserves existing end panel once and build cache tracks left/right panel thickness', () => {
  const model = createEditorModel(platform, sceneOf([cabinet(1, 0)]));
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort });
  assert.equal(commands.arrayKitchenUnit(3, 1), 3);
  assert.deepEqual(model.scene.wardrobes.map(w => Math.round(w.x * 10) / 10), [0, 61.8, 121.8, 181.8]);
  const fpBefore = sceneGeometryFingerprint(model.scene, {}, {});
  const wFpBefore = wardrobeDesignFingerprint(model.activeCabinet(), 1, {}, {});
  model.activeCabinet().state.leftPanelThickness = 1.2;
  assert.notEqual(sceneGeometryFingerprint(model.scene, {}, {}), fpBefore);
  assert.notEqual(wardrobeDesignFingerprint(model.activeCabinet(), 1, {}, {}), wFpBefore);
});
