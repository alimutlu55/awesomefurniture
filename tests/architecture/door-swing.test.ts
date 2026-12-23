import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createFrontMotionState, doorFrontKey } from '../../src/view-3d/presentation/front-motion-state';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { overlapDepth } from '../../src/documents/domain/plan-clearances';
import { frontSolids, type MovingFront, solveFrontTravel } from '../../src/build/domain/wardrobe/front-travel';
import { makePiece } from '../../src/build/domain/make-parts';
import { createMake3d } from '../../src/documents/presentation/make/make-3d';
import { createFrontAnimation } from '../../src/view-3d/presentation/front-animation';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { PUSH_TO_OPEN } from '../../src/catalogue/domain/wardrobe/handles';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

const DEG = Math.PI / 180;

const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, group?: THREE.Object3D) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  group?.add(m);
  return m;
};

function renderDoors(change: Partial<ReturnType<typeof createEditorState>>) {
  const design = createEditorState(platform);
  Object.assign(design, { doors: 'hinged', dividers: [], secs: [[], [], [], [], [], []] }, change);
  const widths = createWardrobeGeometry(PLATFORM_STUDIO, () => design).widths();
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const pivots = renderCabinetDoors(design, widths, group, box as never, (() => new THREE.Group()) as never, { M: () => mat } as never, mat, mat);
  const scene = { poseKey: '', pieces: [{ id: 1, name: 'Wardrobe', x: 0, y: 0, z: 0, angle: 0, design }] };
  pivots.forEach(pivot => Object.assign(pivot.userData, { state: design, wardrobe: 1 }));
  const fronts = createFrontMotionState(), animate = createFrontAnimation(PLATFORM_STUDIO, fronts);
  animate(pivots, scene, 1);
  fronts.start(pivots.map(pivot => doorFrontKey(1, pivot.userData.leaf)), 1);
  animate(pivots, scene, 1);
  group.updateMatrixWorld(true);
  return { design, pivots, group, scene };
}

function assertClear(left: THREE.Object3D, right: THREE.Object3D) {
  const solids = (pivot: THREE.Object3D) => {
    const { boxes, motion, travel } = pivot.userData.frontMotion;
    return frontSolids(boxes, { x: 0, y: 0, z: 0, angle: 0 }, motion, travel);
  };
  for (const a of solids(left)) for (const b of solids(right)) {
    if (a.bottom < b.top && b.bottom < a.top) assert.ok(overlapDepth(a.points, b.points) <= .01);
  }
}

test('3-bay 6-door wardrobe: back-to-back middle leaves stop before colliding while outer leaves open fully', () => {
  // Matches the 240 cm 3-bay wardrobe with 6 hinged doors and default bar handles.
  const { pivots } = renderDoors({ w: 240, h: 240, d: 60, n: 3, wt: [1, 1, 1, 1, 1, 1] });
  assert.equal(pivots.length, 6);

  const degs = pivots.map(p => Math.abs(p.rotation.y) / DEG);
  // Outer leaves (0 and 5) have no neighbour on their hinge side: full 110°.
  assert.ok(Math.abs(degs[0]! - 110) < 0.01, `outer left leaf should open to 110°, got ${degs[0]}`);
  assert.ok(Math.abs(degs[5]! - 110) < 0.01, `outer right leaf should open to 110°, got ${degs[5]}`);

  // Back-to-back middle leaves (1 & 2, 3 & 4) must stop before 90° so handles and slabs never intersect.
  for (const i of [1, 2, 3, 4]) {
    assert.ok(degs[i]! > 75 && degs[i]! < 90, `inner leaf ${i} should stop cleanly before 90°, got ${degs[i]}`);
  }
  assert.ok(Math.abs(degs[1]! - degs[2]!) < 0.05, 'symmetric pair (1, 2) stops at the same angle');
  assert.ok(Math.abs(degs[3]! - degs[4]!) < 0.05, 'symmetric pair (3, 4) stops at the same angle');

  assertClear(pivots[1]!, pivots[2]!);
  assertClear(pivots[3]!, pivots[4]!);
});

test('handleless (push-to-open) back-to-back doors open up to ~90° without colliding', () => {
  const { pivots } = renderDoors({
    w: 240, h: 240, d: 60, n: 3, wt: [1, 1, 1, 1, 1, 1],
    materials: { ...resolveMaterials(createEditorState(platform)), handleFinish: PUSH_TO_OPEN },
  });
  const degs = pivots.map(p => Math.abs(p.rotation.y) / DEG);
  assert.ok(Math.abs(degs[0]! - 110) < 0.01);
  assert.ok(Math.abs(degs[5]! - 110) < 0.01);
  for (const i of [1, 2, 3, 4]) {
    assert.ok(degs[i]! >= 89.5 && degs[i]! <= 90.5, `handleless inner leaf ${i} should open to ~90°, got ${degs[i]}`);
  }
  assertClear(pivots[1]!, pivots[2]!);
  assertClear(pivots[3]!, pivots[4]!);
});

test('Make opens the same six doors up to contact with their actual mounted handles', () => {
  const { scene, pivots } = renderDoors({ w: 240, h: 240, d: 60, n: 3, wt: [1, 1, 1, 1, 1, 1] });
  const piece = makePiece(PLATFORM_STUDIO, scene, 1)!;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  const renderer = createMake3d(PLATFORM_STUDIO, { contact } as unknown as Parameters<typeof createMake3d>[1], new THREE.Scene());
  try {
    renderer.show(piece, { x: 0, y: 0, z: 0, angle: 0 });
    const partNumbers = new Set(piece.parts.filter(p => p.stock === 'door').map(p => p.n));
    const leaves = renderer.group.children.filter(o => o.type === 'Mesh' && partNumbers.has(o.userData.n))
      .sort((a, b) => a.position.x - b.position.x);
    assert.equal(leaves.length, 6);
    renderer.setOpen(1);
    leaves.forEach((leaf, i) => assert.ok(leaf.quaternion.angleTo(pivots[i]!.quaternion) < .02,
      `Make leaf ${i} should match the editor swing, got ${2 * Math.asin(leaf.quaternion.y) / DEG}° vs ${pivots[i]!.rotation.y / DEG}°`));
  } finally { renderer.dispose(); contact.geometry.dispose(); contact.material.dispose(); }
});


function leaf(x0: number, x1: number, y0: number, y1: number, dir: 1 | -1, angle: number): MovingFront {
  return { boxes: [{ x0, x1, y0, y1, z0: 30.2, z1: 32 }],
    motion: { kind: 'swing', pivot: [dir === 1 ? x0 : x1, 32], dir, angle: angle * DEG },
    pose: { x: 0, y: 0, z: 0, angle: 0 }, owner: 1 };
}

test('back-to-back doors at different heights can both open fully', () => {
  const leaves = [leaf(.1, 39.9, 10, 110, -1, 110), leaf(40.1, 79.9, 112, 230, 1, 110)];
  assert.deepEqual(solveFrontTravel(leaves, [], [], [1, 1])(1), [1, 1]);
});

test('same-side hinges let the narrower swing move away when the wider swing is blocked', () => {
  const leaves = [leaf(.1, 30, 10, 230, 1, 95), leaf(30.2, 85, 10, 230, 1, 155)];
  const [first, second] = solveFrontTravel(leaves, [], [], [1, 1])(1);
  assert.equal(first, 1);
  assert.ok(second! > 0 && second! < 1);
  const a = frontSolids(leaves[0]!.boxes, leaves[0]!.pose, leaves[0]!.motion, first)[0]!;
  const b = frontSolids(leaves[1]!.boxes, leaves[1]!.pose, leaves[1]!.motion, second)[0]!;
  assert.ok(overlapDepth(a.points, b.points) <= .01);
});
