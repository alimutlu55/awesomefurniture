import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { addOpening, moveOpening, moveOpening2D, setWallSize } from '../../src/room/domain/studio-edit';
import { studioProblems } from '../../src/room/domain/studio-validation';
import { surfaceProfile, withSurfaceProfile } from '../../src/room/domain/surface-profile';
import { fitOpenings, openingTopLimit, wallTopOver } from '../../src/room/domain/opening-fit';
import { wallFaceShape } from '../../src/room/domain/wall-face';
import { headroomAbove } from '../../src/basics/domain/geometry/profile-clearance';
import { signedArea } from '../../src/basics/domain/geometry/profile-polygon';
import { wallExtent, wallLine, type Studio, type StudioOpening } from '../../src/design/domain/studio/studio';
import { cleanStudio } from '../../src/room/domain/studio-clean';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { platformStudio } from '../../src/catalogue/domain/studio-context';

const WALL = { kind: 'wall' as const, id: 'w1' };
const door = (offset: number, extra: Partial<StudioOpening> = {}): StudioOpening => ({ id: 'o1', wall: 'w1', kind: 'door', offset, width: 80, height: 208, sill: 0, ...extra });

/** The back wall shaped as it was reported: high on the left, sloping down to the floor at the right end. */
function slopedRoom(openings: StudioOpening[] = []): Studio {
  const room = rectangleStudio(350, 300, 260), s = surfaceProfile(room, WALL)!, at = (x: number) => s.bounds.minX + x;
  const shaped = withSurfaceProfile(room, WALL, [{ x: at(0), y: 0 }, { x: at(350), y: 0 }, { x: at(178.1), y: 117.2 }, { x: at(0), y: 260 }])!;
  return { ...shaped, openings: openings.map(o => ({ ...o, offset: o.offset + s.bounds.minX })) };
}
const offsetOf = (room: Studio, x: number) => surfaceProfile(room, WALL)!.bounds.minX + x;

test('a rectangle standing over a span reaches the lowest the outline comes over it', () => {
  const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  assert.equal(headroomAbove(square, 10, 90, 0), 100);
  assert.equal(headroomAbove(square, 0, 100, 0), 100, 'its sides may touch the outline');
  assert.equal(headroomAbove(square, 50, 150, 0), 0, 'a foot outside the outline leaves no room');
  const slope = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];
  assert.ok(Math.abs(headroomAbove(slope, 10, 40, 0) - 60) < 1e-9, 'under a slope, its low end over the span');
  const notch = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }, { x: 60, y: 30 }, { x: 60, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  assert.equal(headroomAbove(notch, 30, 70, 0), 0, 'an edge rising through the foot leaves no room');
  assert.equal(headroomAbove(notch, 30, 70, 40), 100, 'above the notch there is room again');
});

test('a plain wall keeps the rule of its height', () => {
  const room = rectangleStudio(350, 300, 260), w = room.walls[0]!;
  assert.equal(wallTopOver(w, door(100)), 260);
  assert.equal(openingTopLimit(w, door(100)), 255);
});

test('a door may not stick out of its wall\'s shape (the reported room)', () => {
  const broken = slopedRoom([door(280)]);
  assert.match(studioProblems(PLATFORM_STUDIO, broken).join(), /Keep the door inside its wall’s shape, with 7 cm of wall above and beside it/);
  const fine = slopedRoom([door(60, { height: 160 })]);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, fine), []);
  // The wall over a door is the slope at the door's far side, its trim's width beside it included.
  const w = fine.walls[0]!, o = fine.openings[0]!, [top, mid] = [w.outline![3]!, w.outline![2]!], right = o.offset + 40 + 7;
  assert.ok(Math.abs(wallTopOver(w, o) - (top.y + (right - top.t) * (mid.y - top.y) / (mid.t - top.t))) < 1e-6);
  assert.match(studioProblems(PLATFORM_STUDIO, slopedRoom([door(60, { height: 180 })])).join(), /inside its wall’s shape/);
});

test('the gate refuses every edit that would push an opening out of its wall\'s shape', () => {
  const fine = slopedRoom([door(60, { height: 160 })]);
  // Drawing the slope down through the door.
  const s = surfaceProfile(fine, WALL)!, at = (x: number) => s.bounds.minX + x;
  const cut = withSurfaceProfile(fine, WALL, [{ x: at(0), y: 0 }, { x: at(350), y: 0 }, { x: at(60), y: 150 }, { x: at(0), y: 260 }])!;
  assert.ok(studioProblems(PLATFORM_STUDIO, cut).length, 'a slope through a door is refused');
  // Sliding the door along under the slope, or lowering the wall over it.
  assert.ok(studioProblems(PLATFORM_STUDIO, moveOpening(PLATFORM_STUDIO, fine, 'o1', offsetOf(fine, 250))!).length);
  assert.ok(studioProblems(PLATFORM_STUDIO, setWallSize(PLATFORM_STUDIO, fine, 'w1', { height: 180 })!).length);
  // A window lifted into the slope stops under it.
  const win = slopedRoom([{ id: 'o2', wall: 'w1', kind: 'window', offset: 100, width: 60, height: 60, sill: 50 }]);
  const lifted = moveOpening2D(PLATFORM_STUDIO, win, 'o2', win.openings[0]!.offset, 500)!, o = lifted.openings[0]!;
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, lifted), []);
  const limit = openingTopLimit(lifted.walls[0]!, o);
  assert.ok(o.sill + o.height <= limit && o.sill + o.height > limit - .1, 'as high as it goes, to the millimetre below');
});

test('a door added to a shaped wall goes where it fits', () => {
  // Full height on the left, stepped down to 150 cm from 200 cm along: the middle is under the step.
  const room = rectangleStudio(350, 300, 260), s = surfaceProfile(room, WALL)!, at = (x: number) => s.bounds.minX + x;
  const stepped = withSurfaceProfile(room, WALL, [{ x: at(0), y: 0 }, { x: at(350), y: 0 }, { x: at(350), y: 150 }, { x: at(200), y: 150 },
    { x: at(200), y: 260 }, { x: at(0), y: 260 }])!;
  const next = addOpening(PLATFORM_STUDIO, stepped, 'w1', 'door')!, o = next.openings[0]!;
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, next), []);
  assert.ok(o.offset + o.width / 2 + 7 <= at(200) + .01, 'clear of the step by its trim, as near the middle as it can be');
  assert.ok(o.offset + o.width / 2 + 7 > at(200) - 1.01);
  assert.equal(addOpening(PLATFORM_STUDIO, slopedRoom(), 'w1', 'door'), null, 'under the reported slope a door fits nowhere');
});

test('the face of a shaped wall is notched for its doors, never cut by a hole outside it', () => {
  const room = slopedRoom([door(60, { height: 160 }), { id: 'o2', wall: 'w1', kind: 'window', offset: 180, width: 50, height: 40, sill: 30 }]);
  const w = room.walls[0]!, ext = wallExtent(room, w, wallLine(room, w)!.length);
  const face = wallFaceShape(ext.start, ext.end, w.height, room.openings, w.outline);
  assert.equal(face.holes.length, 1, 'only the window is a hole');
  const shape = signedArea(w.outline!.map(p => ({ x: p.t, y: p.y })));
  assert.ok(Math.abs(Math.abs(signedArea(face.outer)) - (Math.abs(shape) - 80 * 160)) < 1e-6, 'the door is cut out of the outline');
  // Triangulated as the renderer does: the face covers exactly the wall less its door and window.
  const s = new THREE.Shape(face.outer.map(p => new THREE.Vector2(p.x, p.y)));
  s.holes = face.holes.map(h => new THREE.Path(h.map(p => new THREE.Vector2(p.x, p.y))));
  const g = new THREE.ShapeGeometry(s), pos = g.attributes.position!;
  let area = 0;
  for (let i = 0; i < g.index!.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, g.index!.getX(i + k)));
    area += new THREE.Triangle(a, b, c).getArea();
  }
  assert.ok(Math.abs(area - (Math.abs(shape) - 80 * 160 - 50 * 40)) < 1e-3, `face area ${area}`);
});

test('a room saved with a door through its wall\'s shape opens with the door back inside it', () => {
  // Moved along the wall where it fits as it is.
  const roomy = slopedRoom([door(280, { height: 150 })]), moved = fitOpenings(roomy);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, moved), []);
  assert.equal(moved.openings[0]!.height, 150);
  // The reported room: a 208 cm door fits nowhere under that slope, so it stands where the wall is tallest, lowered.
  const reported = slopedRoom([door(280)]), lowered = fitOpenings(reported), o = lowered.openings[0]!;
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, lowered), []);
  assert.ok(o.height < 208 && o.height > 150, `lowered to ${o.height}`);
  // No room anywhere: left out.
  const tiny = slopedRoom([door(280)]);
  const flat = { ...tiny, walls: tiny.walls.map(w => w.id === 'w1' ? { ...w, outline: w.outline!.map(p => ({ ...p, y: Math.min(p.y, 20) })) } : w) };
  assert.deepEqual(fitOpenings(flat).openings, []);
  // A valid room comes back as the same object.
  const fine = slopedRoom([door(60, { height: 160 })]);
  assert.equal(cleanStudio(fine), fine);
  // Through the project codec, as a saved design is read.
  const project = createProjectCodec({ studioCtx: platformStudio() }).parseProject({ schemaVersion: 1, id: 'p1', name: 'Sloped wall', units: 'cm', wardrobes: [], studio: reported });
  assert.deepEqual(project.studio!.openings, lowered.openings);
});
