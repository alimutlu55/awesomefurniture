import { PANEL } from '../wardrobe/catalog.js';

/** What the saved format accepts for any board: whole millimetres from the thinnest sheet to the thickest slab. */
export const BOARD_MM = { min: 18, max: 40, step: 1 } as const;
/** The stock a wardrobe is built from when nothing says otherwise: the carcass board, in millimetres. */
export const DEFAULT_BOARD_MM = Math.round(PANEL * 10);

export const validBoardMillimetres = (mm: number | undefined): mm is number =>
  mm !== undefined && Number.isInteger(mm) && mm >= BOARD_MM.min && mm <= BOARD_MM.max;
