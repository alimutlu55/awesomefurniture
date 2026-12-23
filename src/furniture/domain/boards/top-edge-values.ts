import { savedTop, topThicknessMm, type TopDesign } from '../wardrobe/top-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The numbers of a top's edge as the boards read them, kept apart from their parameter entries (top-parameters.ts) so the
 * board code loads before the parameter registry. To confirm with a workshop: common cutter sizes, no source of its own.
 */

/** A rounded edge's radius: an 8 mm rounding cutter. */
export const TOP_EDGE_RADIUS_MM = 8;
/** What a slanted edge leaves to see. */
export const TOP_SLANT_EDGE_MM = 12;

/** The piece's rounded edge radius, mm: its own, else the platform's; no more than half its board. */
export const topEdgeRadiusMm = (studioCtx: StudioContext, design: TopDesign): number =>
  Math.min(savedTop(design, 'topEdgeRadiusMm') ?? TOP_EDGE_RADIUS_MM, topThicknessMm(studioCtx, design) / 2);
/** How much of the piece's slanted edge is left to see, mm: its own, else the platform's; always some of its board cut away. */
export const topSlantEdgeMm = (studioCtx: StudioContext, design: TopDesign): number =>
  Math.min(savedTop(design, 'topSlantEdgeMm') ?? TOP_SLANT_EDGE_MM, topThicknessMm(studioCtx, design) - 2);
