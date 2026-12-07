/**
 * How a piece is put together, chosen per piece in Make and saved with the design. Outside size stays fixed;
 * back joinery changes the back position, internal board depths and machining.
 */
export const JOINT_SYSTEMS = ['confirmat', 'cam', 'dowel'] as const;
export type JointSystem = typeof JOINT_SYSTEMS[number];
export const BACK_FIXINGS = ['nailed', 'grooved'] as const;
export type BackFixing = typeof BACK_FIXINGS[number];

export const SHELF_THICKNESS_MM = { min: 18, max: 40, default: 18 } as const;
/** The supported range for common carcass stock with the model's 40 mm plinth screws. */
export const WARDROBE_STOCK_MAX_MM = 28;
export const validShelfThickness = (mm: number) => Number.isInteger(mm) && mm >= SHELF_THICKNESS_MM.min && mm <= SHELF_THICKNESS_MM.max;

export interface Construction {
  /** Carcass joints: one-piece connectors screwed through the face (confirmat), cam and dowel (flat-pack), or glued dowels. */
  readonly joints: JointSystem;
  /** The back: nailed into a rebate, or slid into a groove in the boards around it. */
  readonly back: BackFixing;
  /** Finished thickness of the wardrobe's interior shelf boards, in whole millimetres. */
  readonly shelfThicknessMm?: number | undefined;
  /** Finished board stock for a wardrobe when set from its Size panel. */
  readonly panelThicknessMm?: number | undefined;
}
export const DEFAULT_CONSTRUCTION: Construction = { joints: 'confirmat', back: 'nailed' };

/** A piece's construction, its saved choices over the defaults. */
export function constructionOf(design: { construction?: Partial<Construction> | undefined }): Construction {
  const saved = design.construction ?? {};
  const shelf = saved.shelfThicknessMm, panel = saved.panelThicknessMm;
  return {
    joints: JOINT_SYSTEMS.includes(saved.joints as JointSystem) ? saved.joints as JointSystem : DEFAULT_CONSTRUCTION.joints,
    back: BACK_FIXINGS.includes(saved.back as BackFixing) ? saved.back as BackFixing : DEFAULT_CONSTRUCTION.back,
    ...(shelf !== undefined && shelf !== SHELF_THICKNESS_MM.default && validShelfThickness(shelf) ? { shelfThicknessMm: shelf } : {}),
    ...(panel !== undefined && validShelfThickness(panel) ? { panelThicknessMm: panel } : {}),
  };
}
