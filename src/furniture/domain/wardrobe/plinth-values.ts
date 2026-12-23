import { LEG_ENTRY } from '../../../catalogue/domain/hardware/legs-brackets-hardware';
import { standOf, type PieceStand } from '../../../design/domain/furniture/piece-stand';
export { PIECE_STANDS } from '../../../design/domain/furniture/piece-stand';

/**
 * The plinth under a floor-standing piece: its height and, on legs, how far its board stands back from the fronts.
 * One source for the carcass, the parameters, drawings, Make and the 3D view. Kept free of the parameter registry and
 * hardware limits (like make/board-values.ts) so every reader stays acyclic; the plinth board's setback, which asks the
 * piece's base method, is plinth-setback.ts. Centimetres.
 */
/** The plinth height a piece has when nothing is saved: the leg's own bottom gap (8 cm). */
export const DEFAULT_PLINTH_CM = (LEG_ENTRY.rules.clearanceMm.bottomGap ?? 80) / 10;
/** How far a kitchen run's plinth stands back from the fronts when nothing is saved: the leg's front setback (6 cm). */
export const DEFAULT_PLINTH_SETBACK_CM = (LEG_ENTRY.rules.clearanceMm.frontSetback ?? 60) / 10;

export interface PlinthDesign {
  product?: string | undefined;
  unit?: string | undefined;
  plinthHeight?: number | undefined;
  plinthSetback?: number | undefined;
  stands?: PieceStand | undefined;
}

/** Whether the piece stands on a plinth (piece-stand.ts): wardrobes, storage pieces and kitchen floor units as they always
 * have; not a piece hung on a wall or set on the floor, an end panel or a fixture (a sink or hob top, a shelf). */
export const hasPlinth = (d: Pick<PlinthDesign, 'unit' | 'stands'>): boolean => standOf(d) === 'plinth';

export const savedPlinthHeight = (d: PlinthDesign): number | undefined => hasPlinth(d) ? d.plinthHeight : undefined;
/** The plinth under a carcass: 0 for a piece that has none (a wall unit's bottom board is its lower edge). Everything
 * vertical in the engine starts from this, so a wall unit has no dead space under its floor. */
export const plinthOf = (d: PlinthDesign): number => hasPlinth(d) ? (d.plinthHeight ?? DEFAULT_PLINTH_CM) : 0;
