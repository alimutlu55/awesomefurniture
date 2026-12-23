/**
 * Where a fitting is drawn: the boards over and under it, and the sloped or stepped top it meets.
 */
import type { BoxBuilder } from './frame-geometry';

/** A shelf over or under a fitting, across its width; `y1`, its top, where it lies lower than the fitting's (ceiling.js boardUnder). */
export interface FittingPanel { readonly x0: number; readonly x1: number; readonly y1?: number }
/** A fitting meeting a sloped or stepped top. Coordinates are cabinet-centred x and floor-relative y. */
export interface FittingCut {
    /** Working core in the fitting's own x (0 at its left edge) and its height. */
    core: { x0: number; x1: number; h: number };
    /** Box builder that cuts the box's front outline to the top. */
    slab: BoxBuilder;
    /** Lowest clear height over an x span. */
    clearAt(x0: number, x1: number): number;
}
