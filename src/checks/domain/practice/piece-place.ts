import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { unitUnder, worktopsOf } from '../../../layout/domain/kitchen/on-worktop';
import type { Studio } from '../../../design/domain/studio/studio';
import { type Footing, placeOnWall } from '../../../room/domain/wall-place';

const footing = (p: Pick<PlacedPiece, 'x' | 'z' | 'angle'>, { w, d }: { readonly w: number; readonly d: number }): Footing => ({ x: p.x, z: p.z, angle: p.angle, w, d });

/** Where one of the room's pieces stands along its wall. A sink or hob is let into the middle of the worktop, so its wall is
 * the wall of the cabinet under it (kitchen/on-worktop.ts). */
export function placeOf(studioCtx: StudioContext, p: PlacedPiece, all: readonly PlacedPiece[], studio: Studio | undefined): ReturnType<typeof placeOnWall> {
  const units = p.fixture === 'sink' || p.fixture === 'hob' ? all.map(q => ({ ...q, state: q.design })) : [];
  const under = units.length ? unitUnder(worktopsOf(studioCtx, units, true), units, { ...p, state: p.design }) : undefined;
  return placeOnWall(studio, footing(p, p.design), under && footing(under, under.state));
}
