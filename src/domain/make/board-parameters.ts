import { defineParameter } from '../construction/parameter-registry';
import { isKitchen } from '../furniture/furniture-module';
import { BOARD_MM, DEFAULT_BOARD_MM, validBoardMillimetres } from './board-stock';
import { carcassThicknessMm, savedCarcassThicknessMm, savedShelfThicknessMm } from './board-values';
import { supportsNailedBack } from '../wardrobe/carcass';
import { constructionOf } from './make-construction';
import { fitPanelThickness } from './panel-thickness';

/**
 * Board stock thicknesses as parameters, saved under `design.construction` in whole millimetres. Kitchens build from the
 * fixed 18 mm stock for now (carcass.ts), so both settings apply to wardrobes and storage pieces only.
 */

const wardrobe = (design: { product?: string | undefined }) => !isKitchen(design);
export const CARCASS_THICKNESS = defineParameter({
  key: 'carcassThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece'], group: 'boards', label: 'Panel thickness',
  boards: ['side', 'partition', 'top', 'base'],
  saved: savedCarcassThicknessMm,
  fallback: () => DEFAULT_BOARD_MM,
  assign: (design, panelThicknessMm) => {
    if (!wardrobe(design) || !validBoardMillimetres(panelThicknessMm)) return null;
    const candidate = structuredClone(design);
    const { joints, back } = constructionOf(design);
    candidate.construction = { joints, back, panelThicknessMm };
    if (!supportsNailedBack(candidate)) candidate.construction = { ...candidate.construction, back: 'grooved' };
    for (const board of [...candidate.dividers, ...candidate.secs.flat()]) delete board.thicknessMm;
    if (JSON.stringify(candidate) === JSON.stringify(design)) return candidate;
    return fitPanelThickness(design, candidate);
  },
  appliesTo: wardrobe,
});

/** A shelf or divider can set its own thickness (`thicknessMm`): a local override of this value, checked against the same range. */
export const SHELF_THICKNESS = defineParameter({
  key: 'shelfThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece', 'part'], group: 'boards', label: 'Panel thickness',
  boards: ['shelf'],
  saved: savedShelfThicknessMm,
  fallback: carcassThicknessMm,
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
