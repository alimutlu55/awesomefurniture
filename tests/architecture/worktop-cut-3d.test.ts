// A sink in the 3D view: a real hole in the worktop, its bowl inside the cabinet under it, that cabinet's top open round
// it, and only what a moved sink changes drawn again (viewport/kitchen-run-renderer.ts).
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { BOWL_DEPTH } from '../../src/layout/domain/kitchen/worktop-cutouts';
import type { WorktopUnit } from '../../src/layout/domain/kitchen/worktop-places';
import { createKitchenRunRenderer } from '../../src/view-3d/presentation/kitchen-run-renderer';
import { type SinkBasin, sinkWithTap } from '../../src/view-3d/presentation/sink-model';
import { roundHole, slabGeometry } from '../../src/view-3d/presentation/worktop-cut-3d';

const grey = () => new THREE.MeshStandardMaterial();
const resources = { M: (color: string) => new THREE.MeshStandardMaterial({ color }), wood: grey, shade: (color: string) => color };
const unit = (id: number, key: KitchenUnitKey, x: number, z: number, size: { w?: number; d?: number } = {}): WorktopUnit =>
  ({ id, x, y: key === 'base' ? 0 : 90, z, angle: 0, state: { ...createKitchenDesign(PLATFORM_STUDIO, key), ...size } });

/** Two 80 cm base cabinets with a sink of its own on the left one, as the view draws them: a group for each piece, a top
 * board in each cabinet, a basin in the sink's. */
function kitchen() {
  const units = [unit(1, 'base', -40, 0, { w: 80 }), unit(2, 'base', 40, 0, { w: 80 }), unit(3, 'sink-top', -40, 1, { w: 60 })];
  const scene = new THREE.Scene(), material = grey(), m = { steel: material, basin: material, drain: material };
  const groups = units.map(u => {
    const group = new THREE.Group();
    group.position.set(u.x, u.y ?? 0, u.z);
    group.userData.wardrobe = u.id;
    if (u.state.unit === 'base') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(76.4, 1.8, 56), material);
      top.position.set(0, 85.1, 0); top.userData.carcassTop = true;
      group.add(top);
    } else sinkWithTap(group, 0, 0, u.state.w, u.state.d, 0, m);
    return group;
  });
  scene.add(...groups);
  const runs = createKitchenRunRenderer(PLATFORM_STUDIO, scene, resources, () => groups);
  const boards = () => scene.getObjectByName('kitchen-runs')!.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh);
  const worktop = () => boards().find(o => o.position.y > 80)!, plinth = () => boards().find(o => o.position.y < 20)!;
  const top = (id: number) => groups[id - 1]!.children[0] as THREE.Mesh;
  return { units, scene, groups, runs, worktop, plinth, top, basin: groups[2]!.children.find(o => o.userData.fitBowl) as SinkBasin };
}
/** Whether a board is there, straight down at x, z in the room. */
function solidAt(scene: THREE.Scene, mesh: THREE.Mesh, x: number, z: number) {
  scene.updateMatrixWorld(true);
  return new THREE.Raycaster(new THREE.Vector3(x, 300, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh, false).length > 0;
}
const box = (scene: THREE.Scene, o: THREE.Object3D) => { scene.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };

test('the worktop has a hole under the sink, and its size and place stay', () => {
  const { units, scene, runs, worktop } = kitchen();
  runs.sync(units.slice(0, 2));
  const plain = box(scene, worktop());
  assert.equal(solidAt(scene, worktop(), -40, 0), true);
  runs.sync(units);
  assert.equal(solidAt(scene, worktop(), -40, 0), false);
  for (const [x, z] of [[-75, 0], [20, 0], [-40, 28], [-40, -27]] as const) assert.equal(solidAt(scene, worktop(), x, z), true, `${x}, ${z}`);
  const cut = box(scene, worktop());
  for (const side of ['min', 'max'] as const) assert.ok(cut[side].distanceTo(plain[side]) < .01, side);
  runs.dispose();
});

test('the bowl hangs inside the cabinet under it, and that cabinet alone is open round it', () => {
  const { units, scene, runs, top, basin } = kitchen(), whole = top(1).geometry;
  runs.sync(units);
  const bowl = box(scene, basin);
  assert.ok(bowl.min.y > 90 - BOWL_DEPTH - 1 && bowl.min.y < 75);
  assert.equal(solidAt(scene, top(1), -40, 0), false);
  assert.equal(solidAt(scene, top(1), -40, 27), true);
  assert.equal(solidAt(scene, top(2), 40, 0), true);
  // Slid over the joint, its bowl keeps to the cabinet its middle is over; the first cabinet's top is whole again.
  units[2] = { ...units[2]!, x: 10 }; scene.children.find(o => o.userData.wardrobe === 3)!.position.x = 10;
  runs.sync(units);
  assert.equal(top(1).geometry, whole);
  assert.equal(solidAt(scene, top(2), 10, 0), false);
  const [, ...hung] = basin.children;
  assert.ok(Math.min(...hung.map(part => box(scene, part).min.x)) > 1.8);
  // Taken out: every board whole.
  runs.sync(units.slice(0, 2));
  assert.equal(solidAt(scene, top(2), 10, 0), true);
  runs.dispose();
});

test('a sink that moves draws its hole again and nothing else; one that stands still draws nothing', () => {
  const { units, scene, groups, runs, worktop, plinth, top, basin } = kitchen();
  runs.sync(units);
  const boards = [worktop(), plinth()], before = [worktop(), plinth(), top(1), top(2)].map(mesh => mesh.geometry), bowl = basin.children[1];
  runs.sync(units);
  assert.deepEqual([worktop(), plinth(), top(1), top(2)].map((mesh, k) => mesh.geometry === before[k]), [true, true, true, true]);
  units[2] = { ...units[2]!, x: -45 }; groups[2]!.position.x = -45;
  runs.sync(units);
  assert.deepEqual([worktop(), plinth()], boards);
  assert.deepEqual([worktop(), plinth(), top(1), top(2)].map((mesh, k) => mesh.geometry === before[k]), [false, true, false, true]);
  assert.equal(solidAt(scene, worktop(), -73, 0), false);
  assert.equal(basin.children[1], bowl);
  runs.dispose();
});

test('a sink that goes along with its cabinet takes its hole along before the design has moved it', () => {
  const { units, scene, groups, runs, worktop } = kitchen();
  runs.sync(units);
  for (const k of [0, 1]) { units[k] = { ...units[k]!, x: units[k]!.x + 100 }; groups[k]!.position.x += 100; }
  groups[2]!.position.x += 100;
  runs.sync(units);
  assert.equal(solidAt(scene, worktop(), 60, 0), false);
  assert.equal(solidAt(scene, worktop(), 130, 0), true);
  runs.dispose();
});

test('a worktop\'s grain runs along it round a hole as on one without', () => {
  const material = Object.assign(grey(), { userData: { board: true, boardMapping: undefined } }), hole = [{ x: -30, z: -20 }, { x: -30, z: 20 }, { x: 30, z: 20 }, { x: 30, z: -20 }];
  /** How the texture turns with a step along the board: from its top face's own points. */
  const along = (geometry: THREE.BufferGeometry, side: 'x' | 'z') => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry, p = flat.attributes.position!, uv = flat.attributes.uv!, n = flat.attributes.normal!;
    const [u, v] = [new Set<number>(), new Set<number>()];
    for (let i = 0; i < p.count; i += 3) if ((side === 'x' ? n.getY(i) : n.getZ(i)) > .99) for (const j of [i + 1, i + 2]) {
      const dx = p.getX(j) - p.getX(i);
      if (Math.abs(dx) < 5) continue;
      if (Math.abs((side === 'x' ? p.getZ(j) - p.getZ(i) : p.getY(j) - p.getY(i))) > .01) continue;
      u.add(+((uv.getX(j) - uv.getX(i)) / dx).toFixed(5)); v.add(+((uv.getY(j) - uv.getY(i)) / dx).toFixed(5));
    }
    return [[...u], [...v]];
  };
  const plain = slabGeometry(200, 3.8, 60, material), cut = slabGeometry(200, 3.8, 60, material, [hole]);
  for (const face of ['x', 'z'] as const) assert.deepEqual(along(cut, face), along(plain, face), face);
});

test('what is left of a board round a hole keeps its area, also where the hole runs out over an edge', () => {
  const area = (points: readonly { x: number; z: number }[]) => Math.abs(points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]!; return sum + p.x * q.z - q.x * p.z; }, 0) / 2);
  const board = [{ x: 0, z: 0 }, { x: 0, z: 50 }, { x: 80, z: 50 }, { x: 80, z: 0 }];
  const hole = (x0: number, x1: number) => [{ x: x0, z: 10 }, { x: x0, z: 40 }, { x: x1, z: 40 }, { x: x1, z: 10 }];
  const left = (x0: number, x1: number) => roundHole(board, hole(x0, x1)).reduce((sum, piece) => sum + area(piece), 0);
  assert.equal(left(20, 60), 4000 - 1200);
  assert.equal(left(60, 100), 4000 - 600);
  assert.equal(left(90, 100), 4000);
});
