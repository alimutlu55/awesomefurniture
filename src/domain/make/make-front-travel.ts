import type { Board } from '../drawings/cabinet-boards';
import type { Obstacle } from '../drawings/plan-clearances';
import { unitAxes } from '../kitchen/kitchen-runs';
import { frontSolids, type MovingFront, solveFrontTravel } from '../wardrobe/front-travel';
import type { Motion } from './make-hardware';
import type { MakePiece } from './make-parts';

/** The boards are measured from the left and back. Convert that origin to the room before solving. */
export function makeFrontTravel(piece: MakePiece, room: readonly Obstacle[]) {
  const { w, d } = piece.size, { u, v } = unitAxes(piece.piece.angle);
  const pose = { ...piece.piece, x: piece.piece.x - (u.x * w + v.x * d) / 2, z: piece.piece.z - (u.z * w + v.z * d) / 2 };
  const still: Board[] = [], parts: MovingFront[] = [], groups = new Map<Motion, number>();
  const indices = piece.boards.map((board, i) => {
    const motion = piece.motions[i];
    if (!motion) { still.push(board); return -1; }
    let index = groups.get(motion);
    if (index === undefined) {
      index = parts.length;
      groups.set(motion, index);
      parts.push({ boxes: [board], motion, pose, owner: piece.piece.id });
    } else {
      const part = parts[index]!;
      parts[index] = { ...part, boxes: [...part.boxes, board] };
    }
    return index;
  });
  const path = solveFrontTravel(parts, frontSolids(still, pose), room, parts.map(() => 1));
  return (progress: number) => {
    const travel = path(progress);
    return indices.map(i => travel[i] ?? 0);
  };
}
