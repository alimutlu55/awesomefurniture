import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { local } from '../../basics/domain/drawings/plan-point';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import type { MountedBoard } from '../../furniture/domain/boards/cabinet-boards';
import { type Item, mm } from '../../basics/domain/drawings/drawing';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * A piece's filler strips on paper (strip-boards.ts), read from its boards: the face strips where they end up between the
 * piece and the wall or ceiling. The battens behind them are not seen from the front, and the cutting list has them.
 */
const faces = (boards: readonly MountedBoard[]) => boards.filter(b => b.strip?.part === 'face');

/** Seen from the front, the piece's left face `left` along the elevation; filled as its fronts are where a strip is cut from their board. */
export function stripFronts(studioCtx: StudioContext, p: PlacedPiece, boards: readonly MountedBoard[], left: number): Item[] {
  return faces(boards).map(b => ({ kind: 'line', stroke: 'thin', closed: true,
    points: (b.outline ?? [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]).map(q => ({ x: mm(left + q.x), y: mm(p.y + q.y) })),
    ...(b.stock === 'front' ? { fill: getDecor(studioCtx, b.decorId ?? resolveMaterials(p.design).frontDecorId).construction === 'lacquered_mdf' ? 'painted' as const : 'laminated' as const } : {}) }));
}

/** Seen from above, cut through as the walls are: the strips beside the piece (one over it is above the cut). */
export function stripPlan(p: PlacedPiece, boards: readonly MountedBoard[]): Item[] {
  const { w, d } = p.design;
  return faces(boards).filter(b => b.strip!.side !== 'top').map(b => ({ kind: 'line', stroke: 'thin', closed: true,
    points: [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]].map(([x, z]) => local(p, x! - w / 2, z! - d / 2)) }));
}
