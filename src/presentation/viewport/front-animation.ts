import { Box3, Matrix4, type Mesh, type Object3D } from 'three';
import type { DrawingInput } from '../../domain/drawings/room-pieces';
import { placePieces } from '../../domain/drawings/room-pieces';
import { obstacles } from '../../domain/drawings/plan-clearances';
import { pieceBoards } from '../../domain/drawings/unit-detail';
import { unitAxes } from '../../domain/kitchen/kitchen-runs';
import { frontMotions, type Motion } from '../../domain/make/make-hardware';
import { frontSolids, type MovingFront, solveFrontTravel, swingRotation } from '../../domain/wardrobe/front-travel';

type Boxes = MovingFront['boxes'];
export type FrontScene = DrawingInput & { readonly poseKey: string };

interface FrontPivot {
  readonly motion: Motion;
  readonly rest: { x: number; z: number };
  readonly boxes: Boxes;
  travel: number;
}

/** Record the closed pose. Drawer meshes already come from drawerMechanism and the front's slab dimensions. */
export function registerFront(pivot: Object3D, cabinet: Object3D, motion: Motion, bounds?: Boxes): void {
  const rest = { x: pivot.position.x, z: pivot.position.z };
  const boxes: Boxes[number][] = [];
  if (!bounds) {
    pivot.updateWorldMatrix(true, true);
    const inverse = new Matrix4().copy(cabinet.matrixWorld).invert(), matrix = new Matrix4(), box = new Box3();
    pivot.traverse(o => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix.multiplyMatrices(inverse, o.matrixWorld));
      if (!box.isEmpty()) boxes.push({ x0: box.min.x, x1: box.max.x, y0: box.min.y, y1: box.max.y, z0: box.min.z, z1: box.max.z });
    });
  }
  pivot.userData.frontMotion = { motion, rest, boxes: bounds ?? boxes, travel: 0 } satisfies FrontPivot;
}

function moveFront(pivot: Object3D, travel: number) {
  const f = pivot.userData.frontMotion as FrontPivot, { motion, rest } = f;
  f.travel = travel;
  if (motion.kind === 'swing') pivot.rotation.y = swingRotation(motion, travel);
  else if (motion.kind === 'slide') pivot.position.z = rest.z + motion.by * travel;
  else pivot.position.x = rest.x + motion.by * travel;
}

/** A selection or toggle can rebuild a cabinet while its fronts are still moving. */
export function carryFrontTravel(previous: readonly Object3D[], next: readonly Object3D[]) {
  next.forEach((pivot, i) => {
    const before = previous[i]?.userData.frontMotion as FrontPivot | undefined;
    const after = pivot.userData.frontMotion as FrontPivot;
    if (before?.travel && JSON.stringify(before.boxes) === JSON.stringify(after.boxes)
      && JSON.stringify(before.motion) === JSON.stringify(after.motion)) moveFront(pivot, before.travel);
  });
}

export function createFrontAnimation() {
  let scene: FrontScene | null = null, pivots: readonly Object3D[] = [], targets: number[] = [];
  let progress = 1, path: (t: number) => readonly number[] = () => [];
  return (next: readonly Object3D[], input: FrontScene | null, showOpen: object | null, advance: number) => {
    const desired = next.map(pivot => {
      const { state, frontMotion } = pivot.userData;
      return state.open && (frontMotion.motion.kind !== 'slide' || showOpen === state) ? 1 : 0;
    });
    if (pivots !== next || scene !== input || desired.some((t, i) => t !== targets[i])) {
      const moved = scene !== null && scene.poseKey !== input?.poseKey;
      pivots = next; scene = input; targets = desired; progress = 0;
      const from = pivots.map(p => {
        if (moved) moveFront(p, 0);
        return (p.userData.frontMotion as FrontPivot).travel;
      });
      if (!input || !desired.some((t, i) => t !== from[i] || t !== 0)) { progress = 1; return; }
      const placed = placePieces(input), byId = new Map(placed.map(p => [p.id, p]));
      const parts = pivots.map(pivot => {
        const { frontMotion: f, wardrobe: owner } = pivot.userData;
        return { motion: f.motion, boxes: f.boxes, owner, pose: byId.get(owner)! } satisfies MovingFront;
      });
      const movingOwners = new Set(parts.map(p => p.owner));
      const fixed = placed.flatMap(p => {
        if (!movingOwners.has(p.id)) return [];
        const boards = pieceBoards(p, placed), motions = frontMotions(p, placed, boards), { u, v } = unitAxes(p.angle);
        const { w, d } = p.design;
        // Kitchen doors are fixed in the editor. Its drawer fronts are in the registered moving groups.
        const still = boards.filter((_, i) => !motions[i] || (p.design.product === 'kitchen' && motions[i]?.kind === 'swing'));
        return frontSolids(still, { ...p, x: p.x - (u.x * w + v.x * d) / 2, z: p.z - (u.z * w + v.z * d) / 2 });
      });
      path = solveFrontTravel(parts, fixed, obstacles(input.studio, placed), desired, from);
      if (moved) {
        const values = path(1);
        pivots.forEach((pivot, i) => moveFront(pivot, values[i]!));
        progress = 1;
      }
    }
    if (progress === 1) return;
    progress += (1 - progress) * advance;
    if (progress > .999) progress = 1;
    const values = path(progress);
    pivots.forEach((pivot, i) => moveFront(pivot, values[i]!));
  };
}
