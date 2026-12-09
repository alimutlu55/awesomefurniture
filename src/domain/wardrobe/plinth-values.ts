import { isKitchen } from '../furniture/furniture-module';
import { LEG_ENTRY } from '../hardware/legs-brackets-hardware';
import { isFixture, kitchenUnit } from '../kitchen/kitchen-units';

/**
 * The plinth under a floor-standing piece: its height and, on a kitchen run, how far it stands back from the fronts.
 * One source for the carcass, the parameters, drawings, Make and the 3D view. Kept free of the parameter registry and
 * hardware limits (like make/board-values.ts) so every reader stays acyclic. Centimetres.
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
}

/** Whether the piece stands on a plinth: wardrobes, storage pieces and kitchen floor units; not a wall unit, an end
 * panel or a fixture (a sink or hob top, a shelf). */
export const hasPlinth = (d: Pick<PlinthDesign, 'product' | 'unit'>): boolean =>
  isKitchen(d) ? !isFixture(d) && kitchenUnit(d.unit).plinth : true;
/** Whether the piece sets its plinth's setback: a kitchen floor unit, whose run draws one plinth along its units. */
export const hasPlinthSetback = (d: Pick<PlinthDesign, 'product' | 'unit'>): boolean => isKitchen(d) && hasPlinth(d);

export const savedPlinthHeight = (d: PlinthDesign): number | undefined => hasPlinth(d) ? d.plinthHeight : undefined;
/** The plinth under a carcass: 0 for a piece that has none (a wall unit's bottom board is its lower edge). Everything
 * vertical in the engine starts from this, so a wall unit has no dead space under its floor. */
export const plinthOf = (d: PlinthDesign): number => hasPlinth(d) ? (d.plinthHeight ?? DEFAULT_PLINTH_CM) : 0;

export const savedPlinthSetback = (d: PlinthDesign): number | undefined => hasPlinthSetback(d) ? d.plinthSetback : undefined;
/** The plinth's setback behind the fronts; 0 for a piece whose plinth is not a kitchen run's. */
export const plinthSetbackOf = (d: PlinthDesign): number => hasPlinthSetback(d) ? (d.plinthSetback ?? DEFAULT_PLINTH_SETBACK_CM) : 0;
