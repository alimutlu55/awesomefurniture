// The 3D view draws what the cutaway rule decides (view-3d/presentation/view-cutaway.ts): cabinets hide with the parts
// they share and the room's own pieces, the room is told which walls lower, a piece comes back a moment after the view
// clears, and the piece being worked on at once.
import { kitchen } from '../helpers/design-setting-samples';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { kitchenUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { wallLine, type Studio } from '../../src/design/domain/studio/studio';
import { decorCatalog } from '../../src/catalogue/domain/materials/decor-catalog';
import { createViewCutaway } from '../../src/view-3d/presentation/view-cutaway';
import { createKitchenRunRenderer } from '../../src/view-3d/presentation/kitchen-run-renderer';
import { nothingChosen, type EditorCabinet } from '../../src/editing/application/projects/editor-scene';
import type { PieceRef } from '../../src/room/domain/view-cutaway';

const room = rectangleStudio(400, 320);
/** A kitchen unit with its back against a wall, `along` cm from the wall's corner a, as the editor places it. */
function unit(id: number, key: Parameters<typeof kitchen>[0], wallId: string, along: number): EditorCabinet {
  const state = kitchen(key), w = room.walls.find(x => x.id === wallId)!, line = wallLine(room, w)!, out = w.thickness / 2 + state.d / 2;
  return { id, name: String(id), x: line.a.x + line.ux * along + line.nx * out, y: kitchenUnit(key).elevation, z: line.a.z + line.uz * along + line.nz * out, angle: line.angle, state, chosen: nothingChosen() };
}

/** The view over a room of cabinets, with the room's own view and the kitchen runs standing in as recorders. */
function stage(cabinets: EditorCabinet[], studio: Studio | undefined = room) {
  const scene = new THREE.Scene(), groups = cabinets.map(() => new THREE.Group()), camera = new THREE.PerspectiveCamera();
  const seen = { lowered: [] as readonly string[], runs: (_: number) => false, pieces: (_f: 'fixture' | 'furnishing', _id: string) => false, marked: '' };
  let subject: PieceRef | null = null;
  const cutaway = createViewCutaway(PLATFORM_STUDIO, {
    scene, groups: () => groups, room: () => ({ studio, cabinets }), aim: () => ({ subject, focus: { x: 0, z: 160 } }),
    studio: { frame: (_camera, _dt, lowered = []) => { seen.lowered = lowered; }, keptWall: () => undefined, hide: hidden => { seen.pieces = hidden; } },
    runs: { bodies: () => [], hide: hidden => { seen.runs = hidden; } }, mark: ids => { seen.marked = ids; },
  });
  const look = (x: number, y: number, z: number, dt = .016) => { camera.position.set(x, y, z); cutaway.frame(camera, dt); };
  return { scene, groups, seen, cutaway, look, select: (id: number | null) => { subject = id === null ? null : { family: 'cabinet', id: String(id) }; } };
}

test('from behind a wall: the wall lowers, its wall units hide with what they share, its base units stay', () => {
  // 1 and 2 on the front wall (base, wall unit over it), 3 a wall unit on the back wall.
  const s = stage([unit(1, 'base', 'w3', 100), unit(2, 'upper', 'w3', 100), unit(3, 'upper', 'w1', 100)]);
  s.look(0, 320, 900);
  assert.deepEqual(s.seen.lowered, ['w3']);
  assert.deepEqual(s.groups.map(g => g.visible), [true, false, true]);
  assert.deepEqual(s.cutaway.hiddenIds(), [2]);
  assert.equal(s.seen.marked, '2');
  assert.equal(s.seen.runs(2), true, 'a part only unit 2 owns goes with it');
  assert.equal(s.seen.runs(1), false);
  assert.equal(s.scene.getObjectByName('stepped-aside')!.children.length, 1, 'a dashed outline keeps its place');
  s.cutaway.dispose();
  assert.equal(s.scene.getObjectByName('stepped-aside'), undefined);
});
test('a piece comes back a moment after the view clears, so orbiting past its edge does not flicker', () => {
  const s = stage([unit(1, 'upper', 'w3', 100)]);
  s.look(0, 320, 900);
  assert.equal(s.groups[0]!.visible, false);
  s.look(0, 150, 160, .1);
  assert.equal(s.groups[0]!.visible, false, 'still aside 0.1 s after the camera came inside');
  s.look(0, 150, 160, .15);
  assert.equal(s.groups[0]!.visible, true);
  assert.equal(s.scene.getObjectByName('stepped-aside')!.children.length, 0);
  assert.equal(s.seen.marked, '');
});
test('the piece being worked on shows at once, and what blocks the view of it steps aside', () => {
  const s = stage([unit(1, 'upper', 'w3', 100), unit(2, 'tall', 'w1', 200)]);
  s.look(0, 320, 900);
  assert.deepEqual(s.groups.map(g => g.visible), [false, true]);
  s.select(1);
  s.look(0, 320, 900);
  assert.deepEqual(s.groups.map(g => g.visible), [true, true], 'selected: shown without waiting');
});
test('the room\'s own pieces are asked for by family and id, and a cabinet taken out is forgotten', () => {
  const sofa = { id: 's1', kind: 'sofa', type: 'three', x: 0, z: 100, angle: 0, width: 200, depth: 90, height: 85 };
  const studio = { ...room, furnishings: [sofa] } as Studio, cabinets = [unit(1, 'tall', 'w1', 200), unit(2, 'tall', 'w3', 350)];
  const s = stage(cabinets, studio);
  // Working on the tall unit at the back, level with it from inside the room: the sofa stands between.
  s.select(1);
  s.look(-6, 60, 300);
  assert.equal(s.seen.pieces('furnishing', 's1'), true);
  assert.equal(s.seen.pieces('fixture', 's1'), false);
  assert.deepEqual(s.cutaway.hiddenKeys(), ['furnishing:s1']);
  s.select(null);
  s.look(0, 320, 900);
  assert.deepEqual(s.cutaway.hiddenIds(), [2]);
  cabinets.pop();
  s.look(0, 320, 900);
  assert.deepEqual(s.cutaway.hiddenIds(), []);
});
test('from behind the kitchen: the splashback and the tall unit\'s stretch of plinth hide too, and come back in front', () => {
  const marble = { ...kitchen('base').materials, backsplashDecorId: decorCatalog.find(d => d.id.endsWith('-backsplash-12'))!.id };
  const cabinets = [unit(1, 'base', 'w3', 100), unit(2, 'tall', 'w3', 160)].map(c => ({ ...c, state: { ...c.state, materials: marble } })) as EditorCabinet[];
  const scene = new THREE.Scene(), grey = () => new THREE.MeshStandardMaterial(), groups = cabinets.map(() => new THREE.Group()), camera = new THREE.PerspectiveCamera();
  const runs = createKitchenRunRenderer(PLATFORM_STUDIO, scene, { M: grey, wood: grey, shade: color => color });
  runs.sync(cabinets);
  const cutaway = createViewCutaway(PLATFORM_STUDIO, { scene, groups: () => groups, runs, studio: null, room: () => ({ studio: room, cabinets }), aim: () => ({ subject: null, focus: { x: 0, z: 160 } }) });
  const boards = (kind: string) => runs.group.children.filter((o): o is THREE.Mesh => o.userData.kitchenSpan === kind);
  const long = () => { const g = boards('plinth')[0]!.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox!.max.x - g.boundingBox!.min.x); };
  assert.equal(boards('backsplash').length, 1, 'one over the base unit, none on the tall unit\'s own panels');
  const whole = long();
  camera.position.set(0, 320, 900); cutaway.frame(camera, .016);
  assert.deepEqual(groups.map(g => g.visible), [true, false]);
  assert.equal(boards('backsplash')[0]!.visible, false);
  assert.equal(boards('worktop')[0]!.visible, true, 'the worktop is looked over');
  assert.ok(boards('plinth')[0]!.visible && long() < whole - 50, 'the plinth stays under the base unit only');
  camera.position.set(0, 320, -900); cutaway.frame(camera, 1);
  assert.equal(boards('backsplash')[0]!.visible, true);
  assert.equal(long(), whole);
  cutaway.dispose(); runs.dispose();
});
