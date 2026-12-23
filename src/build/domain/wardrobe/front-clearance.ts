/**
 * Shared-solver clearance diagnosis for hinged doors and internal pull-outs.
 *
 * Runs the exact same `solveFrontTravel` collision solver used by the editor and Make 3D
 * (never mutating the user's cabinet dimensions or part sizes) to determine:
 *  1. Whether all doors and drawers clear simultaneously.
 *  2. If a drawer is blocked, which door leaf it contacts and whether a neighbouring leaf on
 *     a shared partition caused that leaf to stop short.
 *  3. Whether parking the neighbouring leaf closed lets the drawer extend fully.
 *  4. Which mounting or layout dimension (shared partition width or hinge-side spacer)
 *     would need to change for both drawers to clear simultaneously.
 */
import type { Obstacle } from '../../../documents/domain/plan-clearances';
import { unitAxes } from '../../../furniture/domain/kitchen/kitchen-runs';
import type { Motion } from '../front-motions';
import type { MakePiece } from '../make-parts';
import { frontSolids, type MovingFront, solveFrontTravel } from './front-travel';
import { hingeFixedBox } from '../../../furniture/domain/wardrobe/hinge-kinematics';
import { frontRevealMmOf } from '../../../furniture/domain/wardrobe/front-values';

export interface BlockedPullout {
  readonly boardIndex: number;
  readonly name: string;
  readonly requestedCm: number;
  readonly reachedCm: number;
  readonly blockedByDoor: number | null;
  readonly neighborDoor: number | null;
  readonly clearsWhenNeighborClosed: boolean;
  readonly requiredPartitionMm: number | null;
  readonly requiredSpacerMm: number | null;
  readonly summary: string;
  readonly fix: string;
}

export interface FrontClearanceReport {
  readonly allClear: boolean;
  readonly blocked: readonly BlockedPullout[];
}

function handleProjectionMm(board: { readonly z1: number }, boxes: readonly MovingFront['boxes'][number][]): number {
  const maxZ = Math.max(board.z1, ...boxes.map(b => b.z1));
  return Math.max(0, Math.round((maxZ - board.z1) * 10));
}

export function analyzeFrontClearance(
  piece: MakePiece,
  room: readonly Obstacle[] = [],
  handles: ReadonlyMap<number, MovingFront['boxes']> = new Map(),
): FrontClearanceReport {
  const { w, d } = piece.size, { u, v } = unitAxes(piece.piece.angle);
  const pose = { ...piece.piece, x: piece.piece.x - (u.x * w + v.x * d) / 2, z: piece.piece.z - (u.z * w + v.z * d) / 2 };
  const still: MovingFront['boxes'][number][] = [];
  const parts: MovingFront[] = [];
  const partBoard: number[] = [];
  const groups = new Map<Motion, number>();

  piece.boards.forEach((board, i) => {
    const boxes = [board, ...(handles.get(i) ?? [])];
    const motion = piece.motions[i];
    if (!motion) { still.push(...boxes); return; }
    let index = groups.get(motion);
    if (index === undefined) {
      index = parts.length;
      groups.set(motion, index);
      parts.push({ boxes, motion, pose, owner: piece.piece.id });
      partBoard.push(i);
    } else {
      const part = parts[index]!;
      parts[index] = { ...part, boxes: [...part.boxes, ...boxes] };
    }
  });
  for (const f of piece.fittings) {
    if (f.kind !== 'hinge') continue;
    const m = piece.motions[f.boards[0] ?? -1];
    if (m?.kind === 'swing' && m.hinge) still.push(hingeFixedBox(m.hinge, m.dir, f.at[1]));
  }

  const fixed = frontSolids(still, pose);
  const allEnd = solveFrontTravel(parts, fixed, room, parts.map(() => 1))(1);
  const blocked: BlockedPullout[] = [];

  parts.forEach((part, idx) => {
    if (part.motion.kind !== 'slide') return;
    const travel = allEnd[idx] ?? 0;
    if (travel >= 0.999) return;

    const boardIdx = partBoard[idx]!;
    const drawerBoard = piece.boards[boardIdx]!;
    const requestedCm = Math.round(part.motion.by * 100) / 100;
    const reachedCm = Math.round(part.motion.by * travel * 100) / 100;

    // Find a swinging door overlapping this drawer's X/Y opening that stopped short.
    let blockedByPart = -1;
    let blockedByDoor: number | null = null;
    for (let j = 0; j < parts.length; j++) {
      const other = parts[j]!;
      if (other.motion.kind !== 'swing' || (allEnd[j] ?? 1) >= 0.999) continue;
      const db = piece.boards[partBoard[j]!]!;
      if (db.x0 < drawerBoard.x1 && db.x1 > drawerBoard.x0 && db.y0 < drawerBoard.y1 && db.y1 > drawerBoard.y0) {
        blockedByPart = j;
        blockedByDoor = partBoard[j]!;
        break;
      }
    }

    // Check if that door shares a partition with an opposite-hinged neighbouring leaf.
    let neighborPart = -1;
    let neighborDoor: number | null = null;
    if (blockedByPart >= 0) {
      const m = parts[blockedByPart]!.motion;
      if (m.kind === 'swing') {
        for (let j = 0; j < parts.length; j++) {
          if (j === blockedByPart) continue;
          const om = parts[j]!.motion;
          if (om.kind !== 'swing' || om.dir === m.dir) continue;
          const db = piece.boards[blockedByDoor!]!, nb = piece.boards[partBoard[j]!]!;
          const gapX = Math.abs(m.pivot[0] - om.pivot[0]);
          if (gapX < 1.5 && db.y0 < nb.y1 && db.y1 > nb.y0) {
            neighborPart = j;
            neighborDoor = partBoard[j]!;
            break;
          }
        }
      }
    }

    let clearsWhenNeighborClosed = false;
    if (neighborPart >= 0) {
      const nb = piece.boards[neighborDoor!]!;
      const soloDesired = parts.map((p, k) => {
        if (k === neighborPart) return 0;
        // Also keep any drawer in the neighbor's bay closed during this single-bay check.
        if (p.motion.kind === 'slide' && k !== idx) {
          const sb = piece.boards[partBoard[k]!]!;
          if (sb.x0 < nb.x1 && sb.x1 > nb.x0) return 0;
        }
        return 1;
      });
      const soloEnd = solveFrontTravel(parts, fixed, room, soloDesired)(1);
      clearsWhenNeighborClosed = (soloEnd[idx] ?? 0) >= 0.999;
    }

    let requiredPartitionMm: number | null = null;
    let requiredSpacerMm: number | null = null;
    let summary = `${drawerBoard.name} reaches ${reachedCm.toFixed(1)} of ${requestedCm.toFixed(1)} cm before hitting an obstruction.`;
    let fix = 'Increase front clearance or open one bay at a time.';

    if (blockedByDoor !== null && neighborDoor !== null) {
      const db = piece.boards[blockedByDoor]!, nb = piece.boards[neighborDoor]!;
      const t1 = Math.round((db.z1 - db.z0) * 10), t2 = Math.round((nb.z1 - nb.z0) * 10);
      const dm = parts[blockedByPart]!.motion, nm = parts[neighborPart]!.motion;
      const revealMm = dm.kind === 'swing' && dm.hinge ? Math.round(dm.hinge.revealMm) : frontRevealMmOf(piece.piece.design);
      const h1 = handleProjectionMm(db, parts[blockedByPart]!.boxes);
      const h2 = handleProjectionMm(nb, parts[neighborPart]!.boxes);
      const currentPartitionMm = dm.kind === 'swing' && nm.kind === 'swing' && dm.hinge && nm.hinge
        ? Math.round(Math.abs(dm.hinge.uprightFaceX - nm.hinge.uprightFaceX) * 10)
        : 18;
      requiredPartitionMm = t1 + t2 + revealMm + h1 + h2;
      requiredSpacerMm = Math.max(0, Math.ceil((requiredPartitionMm - currentPartitionMm) / 2));
      summary = `Two ${t1} mm leaves sharing an ${currentPartitionMm} mm partition collide when opened together, limiting ${drawerBoard.name.toLowerCase()} to ${reachedCm.toFixed(1)} of ${requestedCm.toFixed(1)} cm.`;
      fix = clearsWhenNeighborClosed
        ? `Open one drawer at a time (neighboring leaf closed), or widen the shared partition to ≥ ${requiredPartitionMm} mm (or add a ≥ ${requiredSpacerMm} mm hinge-side spacer per bay) for simultaneous access.`
        : `Widen the shared partition to ≥ ${requiredPartitionMm} mm (or add a ≥ ${requiredSpacerMm} mm hinge-side spacer per bay).`;
    } else if (blockedByDoor !== null) {
      summary = `${drawerBoard.name} stops at ${reachedCm.toFixed(1)} of ${requestedCm.toFixed(1)} cm against the open door leaf.`;
      fix = 'Use a zero-protrusion 155° hinge or clear the obstruction limiting the door swing.';
    }

    blocked.push({
      boardIndex: boardIdx,
      name: drawerBoard.name,
      requestedCm,
      reachedCm,
      blockedByDoor,
      neighborDoor,
      clearsWhenNeighborClosed,
      requiredPartitionMm,
      requiredSpacerMm,
      summary,
      fix,
    });
  });

  return { allClear: blocked.length === 0, blocked };
}
