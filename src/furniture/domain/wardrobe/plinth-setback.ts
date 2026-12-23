import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import type { FurnitureDesign } from '../furniture-module';
import { methodDeclares, type MethodDesign } from '../construction/piece-methods';
import { DEFAULT_PLINTH_SETBACK_CM, hasPlinth, type PlinthDesign } from './plinth-values';

/**
 * How far a piece's plinth board stands back from the fronts (B28: the legs method's own `plinthSetback`), and whether
 * the board is its kitchen run's. Apart from plinth-values.ts because it asks the piece's base method (`METHODS`, and the
 * furniture modules through them): plinth-values.ts stays a leaf the carcass readers load first. Centimetres.
 */
export type PlinthSetbackDesign = PlinthDesign & Pick<MethodDesign, 'construction'>;

const kindOf = (d: Pick<PlinthDesign, 'product'>) => d as Pick<FurnitureDesign, 'product'>;

/** Whether the piece sets its plinth board's setback: a piece with a plinth whose base method declares it (legs). */
export const hasPlinthSetback = (d: Pick<PlinthSetbackDesign, 'product' | 'unit' | 'construction' | 'stands'>): boolean =>
  hasPlinth(d) && methodDeclares({ ...kindOf(d), construction: d.construction }, 'plinthSetback');
/** Whether the piece's plinth board is its run's: a floor unit of a kind whose runs share one plinth (kitchen units). */
export const sharesRunPlinth = (d: Pick<PlinthDesign, 'product' | 'unit' | 'stands'>): boolean => furnitureTraits(kindOf(d)).sharedPlinth && hasPlinth(d);

export const savedPlinthSetback = (d: PlinthSetbackDesign): number | undefined => hasPlinthSetback(d) ? d.plinthSetback : undefined;
/** The plinth board's setback behind the fronts; 0 for a piece whose base sets none (a plinth frame). */
export const plinthSetbackOf = (d: PlinthSetbackDesign): number => hasPlinthSetback(d) ? (d.plinthSetback ?? DEFAULT_PLINTH_SETBACK_CM) : 0;
