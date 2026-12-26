import type { DrawingInput } from '../../furniture/domain/placed-piece';
import { unitAxes } from '../../basics/domain/geometry/turned';
import { inTheWay } from '../../layout/domain/drawings/obstacles';
import { pieceBoards } from '../../furniture/domain/boards/piece-boards';
import type { Object3D } from 'three';
import { meshBoundsIn } from './frame-geometry';
import { doorFrontKey, slidingLeafKey, type FrontMotionState } from './front-motion-state';
import { placePieces } from '../../layout/domain/room-pieces';
import { frontMotions, tiltRotation, type Motion } from '../../build/domain/front-motions';
import { frontSolids, type MovingFront, solveFrontTravel } from '../../build/domain/wardrobe/front-travel';
import { swingPose } from '../../furniture/domain/wardrobe/hinge-kinematics';
import type { HingeAssembly3D } from './hinge-3d';
import type { FrontLinkage } from './front-mechanism-3d';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

// A tenth of a degree is about 1 mm at the edge of a 60 cm door.
const SHUT_SWING_RADIANS = Math.PI / 1800;
type Boxes = MovingFront['boxes'];
export type FrontScene = DrawingInput & { readonly poseKey: string };

interface FrontPivot {
  readonly motion: Motion;
  readonly rest: { x: number; z: number };
  readonly boxes: Boxes;
  readonly hit: Object3D | undefined;
  travel: number;
  readonly hitTargets: readonly { readonly object: Object3D; readonly z: number }[];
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
  } else if (motion.kind === 'tilt') {
    pivot.rotation.x = tiltRotation(motion, travel);
    // A flap's stays follow it up (front-mechanism-3d.ts liftStays).
    for (const l of (pivot.userData.linkages ?? []) as readonly FrontLinkage[]) l.update(pivot.rotation.x);
  }
  else pivot.position.x = rest.x + motion.by * travel;
}

/** Puts freshly built fronts where their fronts stand now (the travel each has reached), without waiting for the next
 * frame to bind them: a tap between a rebuild and that frame meets an open door where it is drawn open. */
export function poseFronts(pivots: readonly Object3D[], fronts: FrontMotionState): void {
  for (const pivot of pivots) {
    if (!pivot.userData.frontMotion) continue;
    moveFront(pivot, fronts.travel(frontKey(pivot, fronts)));
    // Measured shut when it was registered: its world matrices follow it now, for a raycast before the next render.
    pivot.updateMatrixWorld(true);
  }
}

function frontKey(pivot: Object3D, fronts: FrontMotionState) {
  const { wardrobe, leaf, sliding, item, part } = pivot.userData;
  if (typeof leaf === 'string') return doorFrontKey(wardrobe, leaf);
  if (typeof sliding === 'number') return doorFrontKey(wardrobe, slidingLeafKey(sliding));
  return fronts.itemKey(wardrobe, item, part);
}

/** Eases in and out: a door starts from rest and settles, with no leap in its first frames. */
const eased = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

/** A damper takes hold of a front this near shut, as a share of its travel, and lets it in for this much longer than the
 * whole movement takes. To be seen, not measured: a maker says that a damper works, not how fast. */
const DAMPER_HOLDS = .16, DAMPER_TAKES = .8;
/** Where a front stands while its damper has it: from where it was caught, ever slower, shut at the end. */
const letIn = (caught: { readonly travel: number; readonly at: number }, elapsed: number, end: number) =>
  caught.travel * (1 - (elapsed - caught.at) / (end - caught.at)) ** 2;

/** `advance` in each frame: the share of a whole opening or closing that its time is (1: there at once). */
export function createFrontAnimation(studioCtx: StudioContext, fronts: FrontMotionState) {
  requireStudioCtx(studioCtx, 'createFrontAnimation');
  let scene: FrontScene | null = null, pivots: readonly Object3D[] = [], keys: string[] = [];
  let active: ReturnType<FrontMotionState['request']> = null;
  let resetVersion = fronts.resetVersion(), elapsed = 1;
  // How long this movement takes (1: a whole opening or closing), and where each front its damper has was caught.
  let end = 1, caught: ({ readonly travel: number; readonly at: number } | undefined)[] = [];
  let path: (t: number) => readonly number[] = () => [];
  return (next: readonly Object3D[], input: FrontScene | null, advance: number) => {
    const rebuilt = pivots !== next;
    if (rebuilt) {
      pivots = next;
      keys = pivots.map(pivot => frontKey(pivot, fronts));
      fronts.bind(new Map(pivots.map((pivot, i) => {
        const { motion, boxes } = pivot.userData.frontMotion as FrontPivot;
        const shutTravel = motion.kind === 'swing' || motion.kind === 'tilt' ? SHUT_SWING_RADIANS / motion.angle : undefined;
        return [keys[i]!, { geometry: JSON.stringify([motion, boxes]), shutTravel }];
      })));
    }
    if (rebuilt || resetVersion !== fronts.resetVersion()) {
      resetVersion = fronts.resetVersion();
      pivots.forEach((pivot, i) => moveFront(pivot, fronts.travel(keys[i]!)));
    }
    const request = fronts.request();
    if (!request || !input) { active = null; return; }
    if (rebuilt || scene !== input || active !== request) {
      scene = input; active = request; elapsed = 0; caught = [];
      end = pivots.some((pivot, i) => pivot.userData.damped && request.get(keys[i]!) === 0) ? 1 + DAMPER_TAKES : 1;
      const from = keys.map(key => fronts.travel(key));
      const desired = keys.map((key, i) => request.get(key) ?? from[i]!);
      if (desired.every((target, i) => target === from[i])) {
        fronts.finish(request);
        return;
      }
      const placed = placePieces(studioCtx, input), byId = new Map(placed.map(p => [p.id, p]));
      const parts = pivots.map(pivot => {
        const { frontMotion: f, wardrobe: owner } = pivot.userData;
        return { motion: f.motion, boxes: f.boxes, owner, pose: byId.get(owner)! } satisfies MovingFront;
      });
      const movingOwners = new Set(parts.map(p => p.owner));
      const fixed = placed.flatMap(p => {
        if (!movingOwners.has(p.id)) return [];
        const boards = pieceBoards(studioCtx, p, placed), motions = frontMotions(studioCtx, p, placed, boards), { u, v } = unitAxes(p.angle);
        const { w, d } = p.design;
        // What moves is in the registered moving groups: drawers, door leaves (a kitchen unit's too), a blind corner's door (front-swing.ts).
        const still = boards.filter((_, i) => !motions[i]);
        return frontSolids(still, { ...p, x: p.x - (u.x * w + v.x * d) / 2, z: p.z - (u.z * w + v.z * d) / 2 });
      });
      const hingeSolids = pivots.flatMap(pivot => {
        const boxes = pivot.userData.hingeBoxes as Boxes | undefined;
        const owner = byId.get(pivot.userData.wardrobe);
        return boxes && owner ? frontSolids(boxes, owner) : [];
      });
      path = solveFrontTravel(parts, [...fixed, ...hingeSolids], inTheWay(studioCtx, 'front', input.studio, placed), desired, from);
    }
    elapsed = advance >= 1 || elapsed + advance > end - .001 ? end : elapsed + advance;
    const values = path(eased(Math.min(1, elapsed)));
    pivots.forEach((pivot, i) => {
      if (!request.has(keys[i]!)) return;
      let travel = values[i]!;
      if (pivot.userData.damped && request.get(keys[i]!) === 0) {
        if (travel < DAMPER_HOLDS) caught[i] ??= { travel: Math.min(DAMPER_HOLDS, fronts.travel(keys[i]!)), at: elapsed };
        if (caught[i]) travel = elapsed === end ? 0 : letIn(caught[i]!, elapsed, end);
      }
      moveFront(pivot, travel);
      fronts.update(keys[i]!, travel);
    });
    if (elapsed === end) fronts.finish(request);
  };
}
