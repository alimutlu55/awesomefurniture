import type { Board, BoardMaker, BoardRole, BoardStock, MountedBoard } from './cabinet-boards';
import type { P } from '../../../basics/domain/drawings/drawing';
import type { DepthSlope } from '../wardrobe/shape/depth-shape';
import { grainDirectionOf } from '../make/stock-sheet';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Grain axis for a front-plane board (`thin = z`): horizontal decors cut with length along `x`, vertical/plain along `y`. */
export const frontGrain = (studioCtx: StudioContext, decorId: string | undefined): 'x' | 'y' =>
  decorId && grainDirectionOf(studioCtx, decorId) === 'horizontal' ? 'x' : 'y';

/** Grain axis for a side/partition board (`thin = x`): horizontal decors cut with length along depth `z`, else height `y`. */
export const uprightGrain = (studioCtx: StudioContext, decorId: string | undefined): 'y' | 'z' =>
  decorId && grainDirectionOf(studioCtx, decorId) === 'horizontal' ? 'z' : 'y';

/** When a side/partition runs its grain along depth `z`, its visible front edge (`z = z1`) sits at `u1` (`W1`), not `v1` (`L1`). */
export const uprightFrontBand = (grain: 'y' | 'z', edges: string, decorId?: string): Partial<Board> =>
  grain === 'z' && edges === 'L1'
    ? { banding: { u1: { thicknessMm: 0, preMillMm: 0, ...(decorId ? { decorId } : {}), role: 'exposed' } } }
    : {};

/** Trapezoidal side or partition board under a planar front-to-back eaves slope: up to the roof board's underside, or
 * (`to = 'over'`) up through it to its outer face, as a partition a split roof board stops either side of. */
export function depthSlopedUpright(
  studioCtx: StudioContext,
  makeBoard: BoardMaker,
  name: string,
  stock: BoardStock,
  role: BoardRole,
  box: { x0: number; x1: number; y0: number; z0: number; z1: number },
  edges: string,
  decorId: string | undefined,
  slope: Extract<DepthSlope, { kind: 'planar' }>, to: 'under' | 'over' = 'under',
): MountedBoard {
  const grain = uprightGrain(studioCtx, decorId), heightAt = to === 'over' ? slope.overAt : slope.underAt;
  const yRear = heightAt(box.z0), yFront = heightAt(box.z1), y1 = Math.max(yRear, yFront);
  const sideOutline: P[] = [
    { x: box.z0, y: box.y0 }, { x: box.z1, y: box.y0 },
    { x: box.z1, y: yFront }, { x: box.z0, y: yRear },
  ];
  return makeBoard(name, stock, role, { ...box, y1 }, edges, grain, {
    ...uprightFrontBand(grain, edges, decorId),
    sideOutline,
    note: 'cut to the depth slope, see Section A–A',
  });
}

/** A partition a split top stops at, running up through it: to the top's face, or under a depth slope to the roof
 * board's outer face, cut to the slope. */
export function throughPartition(
  studioCtx: StudioContext,
  makeBoard: BoardMaker,
  box: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number },
  decorId: string | undefined, slope: DepthSlope,
): MountedBoard {
  if (slope.kind === 'planar') return depthSlopedUpright(studioCtx, makeBoard, 'Partition', 'carcass', 'partition', box, 'L1', decorId, slope, 'over');
  const grain = uprightGrain(studioCtx, decorId);
  return makeBoard('Partition', 'carcass', 'partition', box, 'L1', grain, uprightFrontBand(grain, 'L1', decorId));
}

/** Roof board sloped front-to-back across depth `d`, split across partitions if wider than a stock sheet. */
export function depthSlopedTopBoards(
  makeBoard: BoardMaker,
  splitAcross: (x0: number, x1: number, make: (a: number, z: number) => MountedBoard) => MountedBoard[],
  w: number,
  d: number,
  stock: number,
  slope: Extract<DepthSlope, { kind: 'planar' }>,
): { readonly boards: MountedBoard[]; readonly y1: number } {
  const y0 = Math.min(slope.underAt(0), slope.underAt(d));
  const y1 = Math.max(slope.frontY, slope.rearY);
  const sideOutline: P[] = [
    { x: 0, y: slope.underAt(0) }, { x: d, y: slope.underAt(d) },
    { x: d, y: slope.frontY }, { x: 0, y: slope.rearY },
  ];
  const bevel = Math.round(slope.bevelDeg * 10) / 10;
  const boards = splitAcross(0, w, (a, z) => ({
    ...makeBoard('Top', 'carcass', 'top', { x0: a, x1: z, y0, y1, z0: 0, z1: d }, 'L1', 'x', {
      sideOutline, note: `sloped front-to-back, bevel ${bevel}°`,
    }),
    cut: { length: z - a, width: slope.runCm, thickness: stock },
  }));
  return { boards, y1 };
}
