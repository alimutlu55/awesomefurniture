import { DEFAULT_BOARD_MM, validBoardMillimetres } from './board-stock';

/**
 * How a piece is put together, chosen per piece in Make and saved with the design. Outside size stays fixed;
 * back joinery changes the back position, internal board depths and machining.
 */
export const JOINT_SYSTEMS = ['confirmat', 'cam', 'dowel'] as const;
export type JointSystem = typeof JOINT_SYSTEMS[number];
export const BACK_FIXINGS = ['nailed', 'grooved'] as const;
export type BackFixing = typeof BACK_FIXINGS[number];

/** Whole millimetres inside the board stock range the saved format accepts (board-stock.ts declares it). */
export const validShelfThickness = (mm: number) => validBoardMillimetres(mm);

export interface Construction {
  /** Carcass joints: one-piece connectors screwed through the face (confirmat), cam and dowel (flat-pack), or glued dowels. */
  readonly joints: JointSystem;
  /** The back: nailed into a rebate, or slid into a groove in the boards around it. */
  readonly back: BackFixing;
  /** Finished thickness of the piece's interior shelf boards, in whole millimetres. */
  readonly shelfThicknessMm?: number | undefined;
  /** Finished board stock for the carcass when set on the piece. */
  readonly panelThicknessMm?: number | undefined;
  /** Finished board stock for drawer-box walls (sides and back, plus applied-front box front), in whole millimetres. */
  readonly drawerThicknessMm?: number | undefined;
  /** True when the piece explicitly opted into stock-backed board selection (keeping fronts and backing independent). */
  readonly stockBacked?: boolean | undefined;
}
export const DEFAULT_CONSTRUCTION: Construction = { joints: 'confirmat', back: 'nailed' };

/** A piece's construction, its saved choices over the defaults. */
export function constructionOf(design: { construction?: Partial<Construction> | undefined }): Construction {
  const saved = design.construction ?? {};
  const shelf = saved.shelfThicknessMm;
  const panel = validBoardMillimetres(saved.panelThicknessMm) ? saved.panelThicknessMm : undefined;
  const drawer = validBoardMillimetres(saved.drawerThicknessMm) ? saved.drawerThicknessMm : undefined;
  const stockBacked = saved.stockBacked === true ? true : undefined;
  return {
    joints: JOINT_SYSTEMS.includes(saved.joints as JointSystem) ? saved.joints as JointSystem : DEFAULT_CONSTRUCTION.joints,
    back: BACK_FIXINGS.includes(saved.back as BackFixing) ? saved.back as BackFixing : DEFAULT_CONSTRUCTION.back,
    ...(shelf !== undefined && shelf !== (panel ?? DEFAULT_BOARD_MM) && validShelfThickness(shelf) ? { shelfThicknessMm: shelf } : {}),
    ...(panel !== undefined ? { panelThicknessMm: panel } : {}),
    ...(drawer !== undefined ? { drawerThicknessMm: drawer } : {}),
    ...(stockBacked ? { stockBacked } : {}),
  };
}
