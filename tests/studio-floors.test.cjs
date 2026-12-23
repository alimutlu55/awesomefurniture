// A plan of several rooms has a floor and a ceiling in every room. The 3D view used to follow one loop of walls, the
// first it found, so a flat of three rooms had boards in one of them and bare ground in the others.
const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { drawPlan } = require('../src/room/domain/studio-draw.ts');
const { rectangleStudio } = require('../src/design/domain/studio/studio-templates.ts');
const { boundedRoomPolygons, roomFloors } = require('../src/room/domain/room-polygons.ts');
const { roomRenderFixture } = require('./helpers/room-render-fixture.cjs');

/** A flat of three rooms: its outer walls, then the walls between rooms. */
function flat() {
  const drawn = drawPlan(PLATFORM_STUDIO, [{ x: 0, z: 0 }, { x: 1200, z: 0 }, { x: 1200, z: 900 }, { x: 0, z: 900 }], [
    { from: { x: 400, z: 0 }, to: { x: 400, z: 400 }, thickness: 10 }, { from: { x: 0, z: 400 }, to: { x: 400, z: 400 }, thickness: 10 },
    { from: { x: 800, z: 900 }, to: { x: 800, z: 500 }, thickness: 10 }, { from: { x: 800, z: 500 }, to: { x: 1200, z: 500 }, thickness: 10 },
  ], { thickness: 20, height: 260 }, () => null);
  assert.equal(drawn.refused, undefined);
  return drawn.studio;
}
/** Points well inside the flat's rooms (two of them in its large middle room), and one outside it. */
const IN_ROOMS = [{ x: 200, z: 200 }, { x: 800, z: 250 }, { x: 200, z: 700 }, { x: 1000, z: 700 }], OUTSIDE = { x: 1500, z: 450 };

/** Whether a flat surface of the room, seen from above, covers a point of the plan. */
function covers(mesh, at) {
  mesh.updateWorldMatrix(true, false);
  const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex();
  const corner = i => new THREE.Vector3().fromBufferAttribute(position, index.getX(i)).applyMatrix4(mesh.matrixWorld);
  const side = (p, q) => (q.x - p.x) * (at.z - p.z) - (q.z - p.z) * (at.x - p.x);
  for (let i = 0; i < index.count; i += 3) {
    const a = corner(i), b = corner(i + 1), c = corner(i + 2), s = [side(a, b), side(b, c), side(c, a)];
    if (s.every(v => v >= 0) || s.every(v => v <= 0)) return true;
  }
  return false;
}
/** The room's flat surfaces as the view draws them: its floor (just under the ground) and its ceiling (at the walls' tops). */
function surfaces(studio, t) {
  roomRenderFixture(t, { wardrobes: 0 });
  const { createStudioRenderer } = require('../src/view-3d/presentation/studio-renderer.ts');
  const scene = new THREE.Scene(), renderer = createStudioRenderer(PLATFORM_STUDIO, scene);
  t.after(() => renderer.dispose());
  renderer.sync(studio);
  const flats = [];
  scene.traverse(o => { if (o.isMesh && o.geometry.type === 'ShapeGeometry' && o.parent?.name !== 'room-light-shell') flats.push(o); });
  const floor = flats.find(m => m.position.y < 0), ceiling = flats.find(m => m.position.y > 100);
  assert.ok(floor && ceiling, 'the room has a floor and a ceiling');
  const shell = scene.getObjectByName('room-light-shell');
  return { floor, ceiling, lid: shell?.children.find(o => o.geometry?.type === 'ShapeGeometry') };
}

test('every room of a plan has a floor and a ceiling, not only the first loop of walls found', t => {
  const studio = flat();
  assert.equal(boundedRoomPolygons(studio).length, 3, 'the flat has three rooms');
  const { floor, ceiling } = surfaces(studio, t);
  for (const at of IN_ROOMS) {
    assert.ok(covers(floor, at), `the floor reaches ${at.x}, ${at.z}`);
    assert.ok(covers(ceiling, at), `the ceiling reaches ${at.x}, ${at.z}`);
  }
  assert.ok(!covers(floor, OUTSIDE) && !covers(ceiling, OUTSIDE), 'neither goes past the outer walls');
});

test('the sun sees every room closed: daylight comes in through the windows only, in each of them', t => {
  const studio = flat(), wall = studio.walls[0];
  const lit = { ...studio, openings: [{ id: 'o1', kind: 'window', wall: wall.id, offset: 100, width: 120, height: 120, sill: 90 }] };
  const { lid } = surfaces(lit, t);
  assert.ok(lid, 'the daylight shell has its lid');
  for (const at of IN_ROOMS) assert.ok(covers(lid, at), `the lid is over ${at.x}, ${at.z}`);
});

test('one room keeps the floor and ceiling it had: its own loop of walls, wall to wall', t => {
  const { floor, ceiling } = surfaces(rectangleStudio(400, 350, 250), t);
  // A rectangle room is centred on x = 0: 400 wide is -200 to 200.
  for (const at of [{ x: -190, z: 10 }, { x: 190, z: 340 }, { x: 0, z: 175 }]) assert.ok(covers(floor, at) && covers(ceiling, at), `${at.x}, ${at.z}`);
  assert.ok(!covers(floor, { x: 400, z: 175 }) && !covers(ceiling, { x: 400, z: 175 }));
});

test('a wall that ends inside a room is not part of its floor\'s edge: the floor runs past both its faces', t => {
  // A room with a wall standing a metre and a half into it from its back wall.
  const drawn = drawPlan(PLATFORM_STUDIO, [{ x: 0, z: 0 }, { x: 600, z: 0 }, { x: 600, z: 400 }, { x: 0, z: 400 }],
    [{ from: { x: 300, z: 0 }, to: { x: 300, z: 150 } }], { thickness: 10, height: 250 }, () => null);
  assert.equal(drawn.refused, undefined);
  const [face] = boundedRoomPolygons(drawn.studio), [floor] = roomFloors(drawn.studio);
  assert.ok(face.length > floor.length, 'the face walks the wall out and back; the floor does not');
  assert.equal(new Set(floor.map(c => c.id)).size, floor.length, 'no corner is passed twice');
  assert.ok(!floor.some(c => c.x === 300 && c.z === 150), 'the wall\'s free end is not a corner of the floor');
  const { floor: boards } = surfaces(drawn.studio, t);
  for (const at of [{ x: 200, z: 75 }, { x: 400, z: 75 }, { x: 300, z: 300 }]) assert.ok(covers(boards, at), `the floor reaches ${at.x}, ${at.z}`);
});

test('walls that close no room stand on a stretch of floor, as before', t => {
  const drawn = drawPlan(PLATFORM_STUDIO, undefined, [{ from: { x: 0, z: 0 }, to: { x: 400, z: 0 } }], { thickness: 10, height: 250 }, () => null);
  assert.deepEqual(roomFloors(drawn.studio), []);
  const scene = new THREE.Scene();
  roomRenderFixture(t, { wardrobes: 0 });
  const renderer = require('../src/view-3d/presentation/studio-renderer.ts').createStudioRenderer(PLATFORM_STUDIO, scene);
  t.after(() => renderer.dispose());
  renderer.sync(drawn.studio);
  const flats = [];
  scene.traverse(o => { if (o.isMesh && o.geometry.type === 'ShapeGeometry') flats.push(o); });
  assert.equal(flats.length, 1, 'a floor and no ceiling');
  assert.ok(covers(flats[0], { x: 200, z: 100 }));
});
