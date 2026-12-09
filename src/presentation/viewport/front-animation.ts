import type { Object3D } from 'three';
import { meshBoundsIn } from './frame-geometry';
import { isLeafOpen, isPulloutOpen, type OpenRenderState } from '../editor/front-actions';
import type { DrawingInput } from '../../domain/drawings/room-pieces';
import { placePieces } from '../../domain/drawings/room-pieces';
import { obstacles } from '../../domain/drawings/plan-clearances';
import { pieceBoards } from '../../domain/drawings/unit-detail';
import { unitAxes } from '../../domain/kitchen/kitchen-runs';
import { frontMotions, type Motion } from '../../domain/make/make-hardware';
import { frontSolids, type MovingFront, solveFrontTravel } from '../../domain/wardrobe/front-travel';
import { swingPose } from '../../domain/wardrobe/hinge-kinematics';
import type { HingeAssembly3D } from './hinge-3d';

type Boxes = MovingFront['boxes'];
export type FrontScene = DrawingInput & { readonly poseKey: string };

interface FrontPivot {
  readonly motion: Motion;
  readonly rest: { x: number; z: number };
  readonly boxes: Boxes;
  readonly hit: Object3D | undefined;
  readonly hitTargets: readonly { readonly object: Object3D; readonly z: number }[];
  travel: number;
}

/** Record the closed pose. Drawer meshes already come from drawerMechanism and the front's slab dimensions. */
export function registerFront(pivot: Object3D, cabinet: Object3D, motion: Motion, bounds?: Boxes, hit?: Object3D): void {
  const rest = { x: pivot.position.x, z: pivot.position.z };
  const hitTargets = hit ? [hit, hit.userData.o as Object3D | undefined].filter(o => o !== undefined)
    .map(object => ({ object, z: object.position.z })) : [];
  pivot.userData.frontMotion = { motion, rest, boxes: bounds ?? meshBoundsIn(pivot, cabinet), hit, hitTargets, travel: 0 } satisfies FrontPivot;
}

function moveFront(pivot: Object3D, travel: number) {
  const f = pivot.userData.frontMotion as FrontPivot, { motion, rest } = f;
  f.travel = travel;
  if (motion.kind === 'swing') {
    const pose = swingPose(motion, travel);
    pivot.rotation.y = pose.rotY;
    pivot.position.x = rest.x + pose.dx;
    pivot.position.z = rest.z + pose.dz;
    const hinges = pivot.userData.hinges as readonly HingeAssembly3D[] | undefined;
    if (hinges) for (const h of hinges) h.update(motion.angle * travel);
  } else if (motion.kind === 'slide') {
    const shift = motion.by * travel;
    pivot.position.z = rest.z + shift;
    if (f.hit) f.hit.userData.pulloutTravel = shift;
    for (const { object, z } of f.hitTargets) object.position.z = z + shift;
  } else pivot.position.x = rest.x + motion.by * travel;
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
  return (next: readonly Object3D[], input: FrontScene | null, stateOfFronts: OpenRenderState, advance: number) => {
    // When specific drawers are opened individually (showOpen !== state), open only the doors
    // covering those drawers' bays so a neighbouring middle leaf stays parked closed out of the way.
    const openPulloutBays = new Map<object, Set<number>>();
    for (const pivot of next) {
      const { state, frontMotion, item } = pivot.userData;
      if (frontMotion.motion.kind !== 'slide' || !isPulloutOpen(state, item, stateOfFronts)) continue;
      if (stateOfFronts.showOpen === state) continue;
      const secs = (state as { secs?: readonly (readonly object[])[] }).secs;
      const bay = secs ? secs.findIndex(sec => sec.includes(item)) : -1;
      if (bay >= 0) (openPulloutBays.get(state) ?? (openPulloutBays.set(state, new Set()), openPulloutBays.get(state)!)).add(bay);
    }
    const desired = next.map(pivot => {
      const { state, frontMotion, item, bay, leaf } = pivot.userData;
      if (frontMotion.motion.kind === 'slide') return isPulloutOpen(state, item, stateOfFronts) ? 1 : 0;
      const selective = openPulloutBays.get(state);
      const leafOpen = typeof leaf === 'string' && stateOfFronts.openLeaves?.has(state)
        ? isLeafOpen(state, leaf, stateOfFronts)
        : undefined;
      if (selective && typeof bay === 'number') return (selective.has(bay) || !!leafOpen) ? 1 : 0;
      if (leafOpen !== undefined) return leafOpen ? 1 : 0;
      return state.open ? 1 : 0;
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
      const hingeSolids = pivots.flatMap(pivot => {
        const boxes = pivot.userData.hingeBoxes as Boxes | undefined;
        const owner = byId.get(pivot.userData.wardrobe);
        return boxes && owner ? frontSolids(boxes, owner) : [];
      });
      path = solveFrontTravel(parts, [...fixed, ...hingeSolids], obstacles(input.studio, placed), desired, from);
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
