import { cornerJointFindings } from '../../src/checks/domain/drawings/corner-joint-findings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry.js';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { handleless } from '../helpers/handleless';
import { cornerReturnJoints } from '../../src/furniture/domain/kitchen/corner-widths';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { nothingChosen, type EditorCabinet } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

const layout = (z = 100): EditorCabinet[] => [
  { id: 1, name: 'Blind', x: 0, z: 0, y: 0, angle: 0,
    state: { ...createEditorState(platform), ...handleless(createKitchenDesign(PLATFORM_STUDIO, 'base', 'corner')), w: 102 }, chosen: nothingChosen() },
  { id: 2, name: 'Return', x: 22, z, y: 0, angle: 270,
    state: { ...createEditorState(platform), ...handleless(createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo')) }, chosen: nothingChosen() },
];

test('short and large pointer jumps stop at the same full corner allowance in either hand and at any room angle', () => {
  for (const frontThickness of [1.8, 1.9, 2.2]) for (const mirror of [-1, 1]) for (const turn of [0, 37, 90, 180, 270]) {
    const angle = turn * Math.PI / 180;
    const transform = (x: number, z: number) => ({ x: 123 + Math.cos(angle) * mirror * x + Math.sin(angle) * z,
      z: -87 - Math.sin(angle) * mirror * x + Math.cos(angle) * z });
    const boxes = layout().map(p => ({ ...p, ...transform(p.x, p.z), angle: mirror * p.angle + turn,
      state: { ...p.state, frontThickness } }));
    const before = structuredClone(boxes), moving = boxes[1]!, geometry = createCabinetGeometry(PLATFORM_STUDIO, () => boxes);
    for (const target of [46.2, -100, -1000]) {
      const result = { ...moving, ...geometry.safeCabinetTranslation(moving, { ...transform(22, target), y: 0 }) };
      const joint = cornerReturnJoints(PLATFORM_STUDIO, result, [boxes[0]!, result])[0]!;
      assert.ok(joint && Math.abs(joint.bodyGap - 4) < .001, `gap ${joint?.bodyGap}, turn ${turn}, hand ${mirror}`);
      assert.equal(geometry.cabinetCollides(result), false);
      assert.deepEqual(cornerJointFindings(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, { pieces: [boxes[0]!, result].map(p => ({ ...p, design: p.state })) })), []);
    }
    assert.deepEqual(boxes, before, 'geometry checks never mutate the saved input');
  }
});

test('a lateral jump cannot pass through a corner even when its destination is clear', () => {
  for (const side of [-1, 1]) {
    const boxes = layout(46.2), moving = boxes[1]!;
    moving.x = side * 100;
    const geometry = createCabinetGeometry(PLATFORM_STUDIO, () => boxes), target = { x: -side * 100, z: moving.z, y: 0 };
    assert.equal(geometry.cabinetCollides({ ...moving, ...target }), false, 'far destination alone is clear');
    const result = geometry.safeCabinetTranslation(moving, target);
    assert.ok(side * result.x > 51, 'the move must stop on its original side of the cabinet');
    assert.equal(geometry.cabinetCollides({ ...moving, ...result }), false, 'derived stock at the stopped pose is also checked');
  }
});

test('an existing bad corner can be moved out but cannot be pushed further through the other cabinet', () => {
  const boxes = layout(47), moving = boxes[1]!, geometry = createCabinetGeometry(PLATFORM_STUDIO, () => boxes);
  assert.equal(geometry.cabinetCollides(moving), true);
  assert.equal(geometry.safeCabinetTranslation(moving, { x: 22, z: 46.5, y: 0 }).z, 47);
  const result = geometry.safeCabinetTranslation(moving, { x: 22, z: 48, y: 0 });
  assert.equal(result.z, 48);
  assert.equal(geometry.cabinetCollides({ ...moving, ...result }), false);
});

test('numeric positions and drag previews enforce the same corner stop; invalid direct drops are refused', () => {
  for (const preview of [false, true]) {
    const scene = { wardrobes: layout(), activeWardrobe: 2, nextWardrobeId: 3 }, messages: string[] = [];
    let checkpoints = 0;
    const commands = createSceneCommands(() => scene, { studioCtx: platformPort, checkpoint: () => { checkpoints++; }, report: m => messages.push(m) });
    if (preview) commands.previewTranslation(2, { x: 22, y: 0, z: -100 });
    else assert.equal(commands.setCabinetPose('z', -100), true);
    assert.ok(Math.abs(scene.wardrobes[1]!.z - 48) < .001);
    assert.equal(commands.settleCabinet(2), null);
    assert.equal(checkpoints, preview ? 0 : 1);
    assert.deepEqual(messages, []);
    scene.wardrobes[1]!.z = 46.2;
    assert.match(commands.settleCabinet(2)!, /overlaps/);
  }
});

test('parallel and vertically separate runs retain free movement', () => {
  for (const change of [{ angle: 0, x: 200 }, { y: 200 }]) {
    const boxes = layout(), moving = boxes[1]!; Object.assign(moving, change);
    const geometry = createCabinetGeometry(PLATFORM_STUDIO, () => boxes), target = { x: moving.x, y: moving.y, z: -100 };
    assert.deepEqual(geometry.safeCabinetTranslation(moving, target), target);
    assert.equal(geometry.cabinetCollides({ ...moving, ...target }), false);
  }
});

test('a vertical jump cannot pass through the corner strip when both endpoint heights are clear', () => {
  const boxes = layout(46.2), moving = boxes[1]!; moving.y = 200;
  const geometry = createCabinetGeometry(PLATFORM_STUDIO, () => boxes);
  const result = geometry.safeCabinetTranslation(moving, { x: moving.x, z: moving.z, y: -200 });
  assert.ok(result.y > 80, 'the strip must stop the descending cabinet near the top, before it can pass through');
  assert.equal(geometry.cabinetCollides({ ...moving, ...result }), false);
});

test('an open L keeps both configured strips instead of sliding one leg through their joint square', () => {
  for (const cornerStrip of [4, 5.3]) {
    const boxes = layout(200), moving = boxes[1]!;
    boxes[0]!.state.w = 60; boxes[0]!.state.cornerStrip = cornerStrip;
    moving.state.w = 60; moving.state.cornerStrip = cornerStrip; moving.x = 60.8 + cornerStrip;
    const geometry = createCabinetGeometry(PLATFORM_STUDIO, () => boxes);
    const result = { ...moving, ...geometry.safeCabinetTranslation(moving, { x: moving.x, y: 0, z: -100 }) };
    assert.ok(Math.abs(result.z - 60.8 - cornerStrip) < .001);
    assert.equal(geometry.cabinetCollides(result), false);
    for (const joint of cornerReturnJoints(PLATFORM_STUDIO, result, [boxes[0]!, result]))
      assert.ok(Math.abs(joint.bodyGap - joint.requiredGap) < .001);
  }
});

test('a corner guard tests only corner fronts: a tall unit beside a base run pushes back past the worktop overhang', () => {
  const unit = (id: number, x: number, z: number, angle: number, kind: 'base' | 'tall'): EditorCabinet => ({ id, name: 'Unit', x, z, y: 0, angle,
    state: { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, kind) }, chosen: nothingChosen() });
  // A base unit with its worktop (2 cm overhang), a tall unit 2 cm forward beside it, and a perpendicular run that gives
  // the tall unit corner guards at its front corners.
  const tall = unit(2, 60, -37, 0, 'tall'), scene = { wardrobes: [unit(1, 0, -39, 0, 'base'), tall, unit(3, -200, 100, 90, 'base')],
    activeWardrobe: 2, nextWardrobeId: 4 };
  assert.equal(createSceneCommands(() => scene, { studioCtx: platformPort }).setCabinetPose('z', -39), true);
  assert.equal(tall.z, -39, 'backs in line with the base unit, not stopped by the worktop\'s front edge');
});
