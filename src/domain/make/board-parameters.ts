import { defineParameter, type ParameterDesign } from '../construction/parameter-registry';
import { PANEL } from '../wardrobe/catalog.js';

/**
 * Board stock thicknesses as parameters, saved under `design.construction` in whole millimetres. Kitchens build from the
 * fixed 18 mm stock for now (carcass.ts), so both settings apply to wardrobes and storage pieces only.
 */

/** What the saved format accepts for any board: whole millimetres from the thinnest sheet to the thickest slab. */
const BOARD_MM = { min: 18, max: 40, step: 1 } as const;
/** The supported range for common carcass stock with the model's 40 mm plinth screws, when the whole wardrobe's stock is set. */
const WARDROBE_STOCK_MAX_MM = 28;
/** The stock a wardrobe is built from when nothing says otherwise: the carcass board, in millimetres. */
export const DEFAULT_BOARD_MM = Math.round(PANEL * 10);

export const validBoardMillimetres = (mm: number | undefined): mm is number =>
  mm !== undefined && Number.isInteger(mm) && mm >= BOARD_MM.min && mm <= BOARD_MM.max;

const wardrobe = (design: { product?: string | undefined }) => design.product !== 'kitchen';
const savedStock = (design: ParameterDesign, key: 'panelThicknessMm' | 'shelfThicknessMm') => {
  const mm = design.construction?.[key];
  return wardrobe(design) && validBoardMillimetres(mm) ? mm : undefined;
};

export const CARCASS_THICKNESS = defineParameter({
  key: 'carcassThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece'], group: 'boards', label: 'Panel thickness',
  saved: d => savedStock(d, 'panelThicknessMm'),
  fallback: () => DEFAULT_BOARD_MM,
  range: (_, platform) => ({ min: platform.min, max: Math.min(platform.max, WARDROBE_STOCK_MAX_MM) }),
  appliesTo: wardrobe,
});

/** A shelf or divider can set its own thickness (`thicknessMm`): a local override of this value, checked against the same range. */
export const SHELF_THICKNESS = defineParameter({
  key: 'shelfThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece', 'part'], group: 'boards', label: 'Panel thickness',
  // A shelf saved at the default thickness is not kept: the wardrobe's stock decides (make-construction.ts).
  saved: d => { const mm = savedStock(d, 'shelfThicknessMm'); return mm === DEFAULT_BOARD_MM ? undefined : mm; },
  fallback: d => CARCASS_THICKNESS.saved(d) ?? CARCASS_THICKNESS.fallback(d),
  appliesTo: wardrobe,
});

export const BOARD_PARAMETERS = [CARCASS_THICKNESS, SHELF_THICKNESS] as const;
