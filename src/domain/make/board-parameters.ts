import { defineParameter, type ParameterDesign } from '../construction/parameter-registry';
import { BOARD_MM, DEFAULT_BOARD_MM, validBoardMillimetres } from './board-stock';
import { supportsNailedBack } from '../wardrobe/carcass';
import { constructionOf } from './make-construction';
import { fitPanelThickness } from './panel-thickness';

/**
 * Board stock thicknesses as parameters, saved under `design.construction` in whole millimetres. Kitchens build from the
 * fixed 18 mm stock for now (carcass.ts), so both settings apply to wardrobes and storage pieces only.
 */

/** The supported range for common carcass stock with the model's 40 mm plinth screws, when the whole wardrobe's stock is set. */
const WARDROBE_STOCK_MAX_MM = 28;
const wardrobe = (design: { product?: string | undefined }) => design.product !== 'kitchen';
const savedStock = (design: ParameterDesign, key: 'panelThicknessMm' | 'shelfThicknessMm') => {
  const mm = design.construction?.[key];
  return wardrobe(design) && validBoardMillimetres(mm) ? mm : undefined;
};

export const CARCASS_THICKNESS = defineParameter({
  key: 'carcassThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece'], group: 'boards', label: 'Panel thickness',
  saved: d => savedStock(d, 'panelThicknessMm'),
  fallback: () => DEFAULT_BOARD_MM,
  assign: (design, panelThicknessMm) => {
    if (!wardrobe(design) || !validBoardMillimetres(panelThicknessMm) || panelThicknessMm > WARDROBE_STOCK_MAX_MM) return null;
    const candidate = structuredClone(design);
    const { joints, back } = constructionOf(design);
    candidate.construction = { joints, back, panelThicknessMm };
    if (!supportsNailedBack(candidate)) candidate.construction = { ...candidate.construction, back: 'grooved' };
    for (const board of [...candidate.dividers, ...candidate.secs.flat()]) delete board.thicknessMm;
    if (JSON.stringify(candidate) === JSON.stringify(design)) return candidate;
    return fitPanelThickness(design, candidate);
  },
  range: (_, platform) => ({ min: platform.min, max: Math.min(platform.max, WARDROBE_STOCK_MAX_MM) }),
  appliesTo: wardrobe,
});

/** A shelf or divider can set its own thickness (`thicknessMm`): a local override of this value, checked against the same range. */
export const SHELF_THICKNESS = defineParameter({
  key: 'shelfThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece', 'part'], group: 'boards', label: 'Panel thickness',
  // A shelf saved at the default thickness is not kept: the wardrobe's stock decides (make-construction.ts).
  saved: d => { const mm = savedStock(d, 'shelfThicknessMm'); return mm === DEFAULT_BOARD_MM ? undefined : mm; },
  fallback: d => CARCASS_THICKNESS.saved(d) ?? CARCASS_THICKNESS.fallback(d),
  assign: (design, shelfThicknessMm) => {
    if (!wardrobe(design) || !validBoardMillimetres(shelfThicknessMm)) return null;
    const now = constructionOf(design);
    const construction = constructionOf({ construction: { ...now, shelfThicknessMm } });
    if (construction.shelfThicknessMm === now.shelfThicknessMm) return { ...design };
    return fitPanelThickness(design, { ...design, construction });
  },
  appliesTo: wardrobe,
});

export const BOARD_PARAMETERS = [CARCASS_THICKNESS, SHELF_THICKNESS] as const;
