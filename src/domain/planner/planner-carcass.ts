import { interiorFloorOf, type PanelStockDesign, wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';

/** The carcass Auto design plans on, in centimetres: the board thickness of the sides, partitions, base and top
 * (`panel`), of the horizontal boards it places inside (shelves, fittings' boards, horizontal dividers: `shelf`, which
 * sets the widest shelf span too) and the height of the base board's top face, where the clear interior starts
 * (`floor`: plinth + base board). Both planners read it from their configuration, never from a design or the catalog,
 * so they stay pure functions of the configuration and their per-configuration caches stay correct. */
export interface PlannerCarcass { readonly panel: number; readonly shelf: number; readonly floor: number }

type CarcassDesign = PanelStockDesign & { plinthHeight?: number | undefined };

/** The piece's carcass and shelf board thicknesses and interior floor (plinth + base board), read through carcass.ts. */
export const plannerCarcass = (design: CarcassDesign): PlannerCarcass =>
  Object.freeze({ panel: wardrobePanelThickness(design), shelf: wardrobeShelfThickness(design), floor: interiorFloorOf(design) });

/** The platform's carcass: the one a configuration without a piece plans on. */
export const PLATFORM_CARCASS: PlannerCarcass = plannerCarcass({});

/** The carcass a planner configuration plans on: the piece's, else the platform's (partial configurations in tests). */
export const carcassOf = (cfg: { readonly carcass?: PlannerCarcass | undefined }): PlannerCarcass => cfg.carcass ?? PLATFORM_CARCASS;

/** Clear interior height of a configuration's cabinet: from the base board's top face to under a top board as thick as
 * the carcass board. `h` defaults to 230 cm, as both planners default it. */
export const interiorHeightOf = (cfg: { readonly h?: unknown; readonly carcass?: PlannerCarcass | undefined }): number => {
  const { panel, floor } = carcassOf(cfg), h = typeof cfg.h === 'number' && Number.isFinite(cfg.h) ? cfg.h : 230;
  return h - floor - panel;
};
