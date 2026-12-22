/** What the saved format accepts for the boards of a cabinet and its shelves: whole millimetres from the thinnest sheet to
 * the thickest slab. */
export const BOARD_MM = { min: 18, max: 40, step: 1 } as const;
/** What it accepts for the walls of a drawer's box. They carry one drawer and not the piece, so they are made of thinner
 * board too: a runner under the bottom takes nothing thicker than 16 mm. */
export const DRAWER_WALL_MM = { min: 12, max: 40, step: 1 } as const;
/** The stock a wardrobe is built from when nothing says otherwise: the carcass board, in millimetres. */
export const DEFAULT_BOARD_MM = 18;

const wholeWithin = ({ min, max }: { readonly min: number; readonly max: number }) => (mm: number | undefined): mm is number =>
  mm !== undefined && Number.isInteger(mm) && mm >= min && mm <= max;
export const validBoardMillimetres = wholeWithin(BOARD_MM);
export const validDrawerWallMillimetres = wholeWithin(DRAWER_WALL_MM);
