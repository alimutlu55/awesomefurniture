import { DEFAULT_BOARD_MM, validBoardMillimetres } from './board-stock';

/**
 * How a piece is put together, chosen per piece in Make and saved with the design. Outside size stays fixed;
 * back joinery changes the back position, internal board depths and machining.
 */
export const JOINT_SYSTEMS = ['confirmat', 'cam', 'dowel'] as const;
export type JointSystem = typeof JOINT_SYSTEMS[number];
export const BACK_FIXINGS = ['nailed', 'grooved'] as const;
export type BackFixing = typeof BACK_FIXINGS[number];
export const BOARD_STOCK_ROLES = ['carcass', 'shelf', 'drawer'] as const;
export type BoardStockRole = typeof BOARD_STOCK_ROLES[number];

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
  /** Board roles that explicitly opted into stock-backed selection (keeping independent fronts and backing). */
  readonly stockBacked?: readonly BoardStockRole[] | undefined;
}
export const DEFAULT_CONSTRUCTION: Construction = { joints: 'confirmat', back: 'nailed' };

/** Canonicalize stock-backed roles into registry order without duplicates. */
export function normalizeStockBacked(roles: readonly BoardStockRole[] | undefined): readonly BoardStockRole[] | undefined {
  if (!roles?.length) return undefined;
  const set = new Set(roles);
  const normalized = BOARD_STOCK_ROLES.filter(role => set.has(role));
  return normalized.length ? normalized : undefined;
}

/** Add one board role to a piece's stock-backed role list. */
export function withStockBackedRole(roles: readonly BoardStockRole[] | undefined, role: BoardStockRole): readonly BoardStockRole[] {
  return normalizeStockBacked([...(roles ?? []), role])!;
}

/** A piece's construction, its saved choices over the defaults. */
export function constructionOf(design: { construction?: Partial<Construction> | undefined }): Construction {
  const saved = design.construction ?? {};
  const shelf = saved.shelfThicknessMm;
  const panel = validBoardMillimetres(saved.panelThicknessMm) ? saved.panelThicknessMm : undefined;
  const drawer = validBoardMillimetres(saved.drawerThicknessMm) ? saved.drawerThicknessMm : undefined;
  const stockBacked = normalizeStockBacked(saved.stockBacked);
  const keepMatchingShelf = stockBacked?.includes('shelf') ?? false;
  return {
    joints: JOINT_SYSTEMS.includes(saved.joints as JointSystem) ? saved.joints as JointSystem : DEFAULT_CONSTRUCTION.joints,
    back: BACK_FIXINGS.includes(saved.back as BackFixing) ? saved.back as BackFixing : DEFAULT_CONSTRUCTION.back,
    ...(shelf !== undefined && validShelfThickness(shelf) && (keepMatchingShelf || shelf !== (panel ?? DEFAULT_BOARD_MM))
      ? { shelfThicknessMm: shelf } : {}),
    ...(panel !== undefined ? { panelThicknessMm: panel } : {}),
    ...(drawer !== undefined ? { drawerThicknessMm: drawer } : {}),
    ...(stockBacked ? { stockBacked } : {}),
  };
}
