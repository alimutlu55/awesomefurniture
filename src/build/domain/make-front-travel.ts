import type { Obstacle } from '../../documents/domain/plan-clearances';
import { unitAxes } from '../../furniture/domain/kitchen/kitchen-runs';
import { frontSolids, type MovingFront, solveFrontTravel } from './wardrobe/front-travel';
import { hingeFixedBox } from '../../furniture/domain/wardrobe/hinge-kinematics';
import type { Motion } from './front-motions';
import type { MakePiece } from './make-parts';

/** The boards are measured from the left and back. Convert that origin to the room before solving. */
export function makeFrontTravel(piece: MakePiece, room: readonly Obstacle[],
  handles: ReadonlyMap<number, MovingFront['boxes']> = new Map()) {
  const { w, d } = piece.size, { u, v } = unitAxes(piece.piece.angle);
  const pose = { ...piece.piece, x: piece.piece.x - (u.x * w + v.x * d) / 2, z: piece.piece.z - (u.z * w + v.z * d) / 2 };
  const still: MovingFront['boxes'][number][] = [], parts: MovingFront[] = [], groups = new Map<Motion, number>();
  const indices = piece.boards.map((board, i) => {
    const boxes = [board, ...(handles.get(i) ?? [])], motion = piece.motions[i];
    if (!motion) { still.push(...boxes); return -1; }
    let index = groups.get(motion);
    if (index === undefined) {
      index = parts.length;
      groups.set(motion, index);
      parts.push({ boxes, motion, pose, owner: piece.piece.id });
    } else {
      const part = parts[index]!;
      parts[index] = { ...part, boxes: [...part.boxes, ...boxes] };
    }
    return index;
  });
  for (const f of piece.fittings) {
    if (f.kind !== 'hinge') continue;
    const m = piece.motions[f.boards[0] ?? -1];
    if (m?.kind === 'swing' && m.hinge) still.push(hingeFixedBox(m.hinge, m.dir, f.at[1]));
  }
  const path = solveFrontTravel(parts, frontSolids(still, pose), room, parts.map(() => 1));
  return (progress: number) => {
    const travel = path(progress);
    return indices.map(i => travel[i] ?? 0);
  };
}
