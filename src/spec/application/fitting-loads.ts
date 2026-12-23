import type { DrawingInput } from '../../furniture/domain/placed-piece';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { placedOnce } from '../../layout/domain/room-pieces';
import { buildPiece } from '../../build/domain/build-model';
import { r1 } from '../../room/domain/wall-place';

/**
 * What each fitting of a piece carries with what is kept in it, beside what it is made to carry: the engine's own load
 * checks (build/domain/physics/structure.ts), the ones `check` reports, read for one piece.
 */
export interface FittingLoad { readonly kg: number; readonly limitKg: number }

export function createFittingLoads({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFittingLoads');
  /** By bay and fitting, each from 1 ("1.2"); the one nearest its limit where a fitting is checked in more than one way. */
  return function loadsOf(input: DrawingInput, id: number | string): ReadonlyMap<string, FittingLoad> {
    const placed = placedOnce(studioCtx, input), piece = placed.find(p => p.id === id), built = piece && buildPiece(studioCtx, piece, placed);
    const checks = (built?.loads ?? []).filter(l => l.unit === 'kg' && l.bay !== undefined && l.item !== undefined).sort((a, b) => a.utilisation - b.utilisation);
    return new Map(checks.map(l => [`${l.bay! + 1}.${l.item! + 1}`, { kg: r1(l.measured), limitKg: r1(l.limit) }]));
  };
}
