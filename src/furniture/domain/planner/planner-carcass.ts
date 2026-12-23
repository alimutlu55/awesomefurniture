import { interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';
import { savedTop, topThickness, type TopDesign } from '../wardrobe/top-values';

import { DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import { INTERIOR_FLOOR } from '../wardrobe/carcass';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The carcass Auto design plans on, in centimetres: the board thickness of the sides, partitions, base and top
 * (`panel`), of the horizontal boards it places inside (shelves, fittings' boards, horizontal dividers: `shelf`, which
 * sets the widest shelf span too) and the height of the base board's top face, where the clear interior starts
 * (`floor`: plinth + base board); `top` the top board's thickness, only where the piece's top is a board of its own
 * (wardrobe/top-values.ts), so a configuration without one keeps its keys. Both planners read it from their configuration, never from a design or the catalog,
 * so they stay pure functions of the configuration and their per-configuration caches stay correct. */
export interface PlannerCarcass { readonly panel: number; readonly shelf: number; readonly floor: number; readonly top?: number }

type CarcassDesign = TopDesign & { plinthHeight?: number | undefined };

/** The piece's carcass and shelf board thicknesses and interior floor (plinth + base board), read through carcass.ts. */
export const plannerCarcass = (studioCtx: StudioContext, design: CarcassDesign): PlannerCarcass =>
  Object.freeze({ panel: wardrobePanelThickness(studioCtx, design), shelf: wardrobeShelfThickness(studioCtx, design), floor: interiorFloorOf(studioCtx, design),
    ...(savedTop(design, 'topThicknessMm') === undefined ? {} : { top: topThickness(studioCtx, design) }) });

/** The platform's carcass: the one a configuration without a piece plans on. A piece with no board stock reads no studio item:
 * its boards are the default board. */
export const PLATFORM_CARCASS: PlannerCarcass = Object.freeze({ panel: DEFAULT_BOARD_MM / 10, shelf: DEFAULT_BOARD_MM / 10, floor: INTERIOR_FLOOR });

/** The carcass a planner configuration plans on: the piece's, else the platform's (partial configurations in tests). */
export const carcassOf = (cfg: { readonly carcass?: PlannerCarcass | undefined }): PlannerCarcass => cfg.carcass ?? PLATFORM_CARCASS;

/** Clear interior height of a configuration's cabinet: from the base board's top face to under the top board, as
 * thick as the carcass board unless it is one of its own. `h` defaults to 230 cm, as both planners default it. */
export const interiorHeightOf = (cfg: { readonly h?: unknown; readonly carcass?: PlannerCarcass | undefined }): number => {
  const { panel, floor, top = panel } = carcassOf(cfg), h = typeof cfg.h === 'number' && Number.isFinite(cfg.h) ? cfg.h : 230;
  return h - floor - top;
};
