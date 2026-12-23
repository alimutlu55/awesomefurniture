import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import test from 'node:test';
import assert from 'node:assert/strict';
import { automaticInstallationParts } from '../../src/layout/domain/kitchen/automatic-installation';
import { cornerCabinetWidths } from '../../src/furniture/domain/kitchen/corner-widths';
import { kitchenSpans } from '../../src/furniture/domain/kitchen/kitchen-runs';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { handleless } from '../helpers/handleless';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry.js';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

const unit = (id: number, x = 0, z = 0, angle = 0, preset = 'cargo') => ({ id, name: 'Cabinet', x, y: 0, z, angle,
  state: { ...createEditorState(platform), ...handleless(createKitchenDesign(PLATFORM_STUDIO, 'base', preset)) }, chosen: nothingChosen() });
const layout = (preset: string) => [
  { ...unit(1, 0, 0, 0, 'corner'), state: { ...unit(1).state, ...handleless(createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner')), w: 102 } },
  unit(2, 22, 48, 270, preset),
];

test('blind corners reserve 40 mm with a long strip and a 22 mm butt-joint return for all fitting types', () => {
  for (const preset of ['cargo', 'drawers', 'base', 'corner']) {
    const boxes = layout(preset), before = structuredClone(boxes);
    // Keep the return's near end exactly 40 mm off the blind cabinet's front for any preset width.
    boxes[1]!.z = 33 + boxes[1]!.state.w / 2;
    const widths = cornerCabinetWidths(PLATFORM_STUDIO, boxes[0]!, boxes);
    assert.deepEqual(widths.map(s => Math.round((s.to - s.from) * 10)), [400, 40, 580]);
    const parts = automaticInstallationParts(PLATFORM_STUDIO, boxes), strip = parts.find(p => p.ownerId === 2 && p.state.unit === 'filler')!;
    assert.equal(strip.state.w, 2.2, '40 mm gross allowance less the adjoining 18 mm front');
    assert.equal(strip.state.h, boxes[1]!.state.h);
    assert.equal(strip.state.d, boxes[1]!.state.d);
    assert.equal(cornerCabinetWidths(PLATFORM_STUDIO, boxes[1]!, boxes).filter(s => s.strip).length, 0, 'return front keeps its nominal width');
    assert.equal(boxes[0]!.state.w, before[0]!.state.w);
    const fronts = piecefronts(PLATFORM_STUDIO, boxes[0]!.state, widths).fronts;
    assert.equal(fronts.filter(f => f.installation).length, 1);
    assert.equal(fronts.find(f => f.installation)!.x1 - fronts.find(f => f.installation)!.x0, 4);
  }
});

test('left and right panels default to 0; configured external ends produce 18 mm boards and cut sheets', () => {
  const a = unit(1, 0, 0, 0, 'base'), b = unit(2, 60, 0, 0, 'base');
  assert.deepEqual(automaticInstallationParts(PLATFORM_STUDIO, [a, b]), [], 'default left and right panel thicknesses are 0');
  a.state.leftPanelThickness = 1.8; b.state.rightPanelThickness = 1.8;
  const ends = automaticInstallationParts(PLATFORM_STUDIO, [a, b]);
  assert.deepEqual(ends.map(p => [p.ownerId, p.side, p.state.w]), [[1, -1, 1.8], [2, 1, 1.8]]);
  assert.ok(Math.abs(ends[0]!.x + 30.9) < 1e-8);
  a.state.rightPanelThickness = 1.8;
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, [a]).length, 2);
  a.state.rightPanelThickness = 0;
  const pieces = placePieces(PLATFORM_STUDIO, { pieces: [a, b].map(p => ({ ...p, design: p.state })) });
  const panels = pieces.filter(p => p.id < 0);
  assert.deepEqual(panels.map(p => p.mark), ['P1L', 'P2R']);
  panels.forEach(p => assert.deepEqual(pieceBoards(PLATFORM_STUDIO, p, pieces).map(b => b.cut), [{ length: 86, width: 58, thickness: 1.8 }]));
});

test('strip and panel defaults, custom values and construction settings survive save/reopen and undo checkpointing', () => {
  const boxes = layout('cargo'), scene: EditorScene = { wardrobes: boxes, activeWardrobe: 2, nextWardrobeId: 3 };
  boxes[1]!.z = 49.8; // Start with the required strip/front clearance already present.
  let undo = 0; const commands = createSceneCommands(() => scene, { studioCtx: platformPort, checkpoint: () => { undo++; } });
  assert.equal(commands.setKitchenConstruction('cornerStrip', 2.5), true);
  assert.equal(commands.setKitchenConstruction('rightPanelThickness', 2.2), true);
  assert.equal(undo, 2);
  const project = sceneToProject(createProject('construction', 'Construction'), scene);
  const restored = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(project)))!;
  const parts = automaticInstallationParts(PLATFORM_STUDIO, restored.wardrobes).filter(p => p.ownerId === 2);
  assert.equal(parts.find(p => p.state.unit === 'filler')!.state.w, .7, '25 mm allocation less 18 mm overlap');
  assert.equal(parts.find(p => p.state.unit === 'end-panel')!.state.w, 2.2);
  // Old projects stored zero for the previous optional strip; these now use the required default.
  boxes[0]!.state.cornerStrip = 0;
  assert.equal(cornerCabinetWidths(PLATFORM_STUDIO, boxes[0]!, boxes).find(s => s.strip)!.to - cornerCabinetWidths(PLATFORM_STUDIO, boxes[0]!, boxes).find(s => s.strip)!.from, 4);
});

test('an added End/Separator pane inherits a shaped wardrobe side and all selected finish/construction settings', () => {
  const a = unit(1); delete a.state.product; delete a.state.unit;
  a.state.w = 180; a.state.h = 240; a.state.d = 64; a.state.frontThickness = 2.2; a.state.fin = 'Walnut';
  a.state.shape = { template: 'custom', top: [{ x: 0, y: 160 }, { x: 180, y: 240 }], back: [150, 225] };
  const scene: EditorScene = { wardrobes: [a], activeWardrobe: 1, nextWardrobeId: 2 };
  const pane = createSceneCommands(() => scene, { studioCtx: platformPort }).addKitchenUnit('end-panel', { beside: true })!;
  assert.ok(pane);
  assert.deepEqual([pane.state.w, pane.state.h, pane.state.d, pane.state.frontThickness, pane.state.fin], [1.8, 240, 64, 2.2, 'Walnut']);
  assert.deepEqual(pane.state.materials, a.state.materials);
  assert.deepEqual(pane.state.shape, { template: 'custom', top: [{ x: 0, y: 240 }, { x: 1.8, y: 240 }], back: [225, 225] });
  assert.ok(Math.abs(pane.x - 90.9) < 1e-8);
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, scene.wardrobes).length, 0, 'manual panes never receive extra finish panes');
});

test('external panels consume physical clearance; exact cabinet contact replaces the two facing finish panels', () => {
  const a = unit(1, 0, 0, 0, 'base'), b = unit(2, 62, 0, 0, 'base');
  const collision = createCabinetGeometry(PLATFORM_STUDIO, () => [a, b]);
  assert.equal(collision.cabinetCollides(a), false, 'one shared 18 mm pane fits in a 20 mm gap');
  assert.equal(collision.cabinetCollides({ ...b, x: 60 }), false, 'a new cabinet at direct contact closes the run');
});

test('two ordinary cabinet fronts meeting at an inside corner receive separate strips on both ends', () => {
  const a = unit(1, 0, 0, 0, 'base'), b = unit(2, 59, 59, 270, 'base');
  const strips = automaticInstallationParts(PLATFORM_STUDIO, [a, b]).filter(p => p.state.unit === 'filler');
  assert.deepEqual(strips.map(p => [p.ownerId, p.side, p.state.w]), [[1, 1, 4], [2, -1, 4]]);
});

test('moving an assembly stops its actual end panel at the wall, and joining a run removes facing panels', () => {
  const a = unit(1, 0, 0, 0, 'base'); a.state.rightPanelThickness = 1.8;
  const wall = { id: 'wall:test', x: 60, z: 0, y: 0, angle: 0, state: { w: 10, h: 270, d: 200 }, chosen: nothingChosen() };
  const collision = createCabinetGeometry(PLATFORM_STUDIO, () => [a], () => [wall]);
  assert.ok(Math.abs(collision.safeCabinetTranslation(a, { x: 100, y: 0, z: 0 }).x - 23.2) < .001);
  a.state.rightPanelThickness = 0;
  const b = unit(2, 120, 0, 0, 'base'), join = createCabinetGeometry(PLATFORM_STUDIO, () => [a, b]);
  assert.ok(Math.abs(join.safeCabinetTranslation(a, { x: 60, y: 0, z: 0 }).x - 60) < .001);
});


test('a roomless plan dimensions both 18 mm ends and the full corner allocation rather than the strip cut', () => {
  const boxes = layout('cargo');
  boxes[0]!.state.leftPanelThickness = 1.8; boxes[1]!.state.rightPanelThickness = 1.8;
  const pieces = boxes.map(p => ({ ...p, design: p.state }));
  const plan = technicalDrawings(PLATFORM_STUDIO, { pieces }, { preset: 'installation' })[0]!;
  const widths = plan.views[0]!.items.flatMap(i => i.kind === 'dims' && i.stops.length === 2 ? [i.stops[1]! - i.stops[0]!] : []);
  assert.equal(widths.filter(w => w === 18).length, 2);
  assert.equal(widths.filter(w => w === 22).length, 0, 'the cutting width belongs to the detail');
  assert.ok(plan.views[0]!.items.some(i => i.kind === 'dims' && i.stops.length === 2 && i.stops[1]! - i.stops[0]! === 40));
  assert.ok(widths.includes(300), 'cargo nominal width is still 300 mm');
});

test('a side panel beside a lower unit covers only the free part of the side: from the worktop up, under a wall unit', () => {
  const kind = (id: number, x: number, key: 'base' | 'tall' | 'upper', y = 0) => ({ id, name: 'Cabinet', x, y, z: 0, angle: 0,
    state: { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, key) }, chosen: nothingChosen() });
  const base = kind(1, 0, 'base'), tall = kind(2, 60, 'tall'), wall = { ...kind(3, 0, 'upper', 142), z: -11.5 };
  const scene: EditorScene = { wardrobes: [base, tall], activeWardrobe: 2, nextWardrobeId: 4 };
  assert.equal(createSceneCommands(() => scene, { studioCtx: platformPort }).setKitchenConstruction('leftPanelThickness', 1.8), true);
  assert.equal(tall.state.leftPanelThickness, 1.8, 'the setting is kept, not cleared because the base unit touches the side');
  const panel = () => automaticInstallationParts(PLATFORM_STUDIO, scene.wardrobes).map(p => [p.ownerId, p.side, p.y, p.state.h]);
  assert.deepEqual(panel(), [[2, -1, 90, 125]], 'stands on the 4 cm worktop over the 86 cm base unit, up to the 215 cm top');
  const pieces = placePieces(PLATFORM_STUDIO, { pieces: scene.wardrobes.map(p => ({ ...p, design: p.state })) });
  assert.deepEqual(pieceBoards(PLATFORM_STUDIO, pieces.find(p => p.id < 0)!, pieces).map(b => b.cut), [{ length: 125, width: 58, thickness: 1.8 }]);
  assert.equal(kitchenSpans(PLATFORM_STUDIO, scene.wardrobes).filter(s => s.kind === 'plinth').length, 1, 'base and tall unit still share one plinth');
  scene.wardrobes.push(wall);
  assert.deepEqual(panel(), [[2, -1, 90, 52]], 'a wall unit beside it leaves the stretch between worktop and wall unit');
  delete tall.state.endPanelSides; scene.wardrobes.splice(0, 1, { ...base, state: { ...base.state, h: 215 } });
  assert.deepEqual(panel(), [], 'a side covered top to bottom takes no panel');
});
