import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { createWardrobeGeometry } from '../../../../furniture/domain/geometry/wardrobe-geometry.js';
import { isKitchen } from '../../../../design/domain/furniture/furniture-traits';
import { seatHeight } from '../../../../furniture/domain/kitchen/kitchen-seats';
import { interiorFloorOf, wardrobePanelThickness } from '../../../../furniture/domain/wardrobe/carcass';
import { fitting, hasTrait } from '../../../../design/domain/wardrobe/fittings';
import { mm } from '../../../../basics/domain/drawings/drawing';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** Less than this is a touch: a fitting standing on a board. Centimetres. */
const TOUCH = .05;

/**
 * What stands on a board in a kitchen unit (a cupboard, an open shelf, an oven: kitchen-seats.ts) has one under it,
 * across its whole width: the unit's base, or its own fixed shelf over the fitting below. And an appliance still fits:
 * the space left over its shelf is no lower than the lowest its kind takes (fittings.ts `min`), or the appliance does
 * not go in. The model's heights, never an appliance maker's niche sizes.
 */
export const fittingSeat: Rule = (studioCtx: StudioContext, _input, pieces) => {
  const out: ManufacturingFinding[] = [];
  for (const p of pieces) {
    if (p.fixture || !isKitchen(p.design) || !p.design.secs?.length) continue;
    const boards = pieceBoards(studioCtx, p, pieces), stock = wardrobePanelThickness(studioCtx, p.design), floor = interiorFloorOf(studioCtx, p.design);
    const geometry = createWardrobeGeometry(studioCtx, () => ({ ...p.design, sel: 0, item: -1, divider: -1, space: null })), widths: number[] = geometry.widths();
    let left = stock;
    widths.forEach((width, bay) => {
      geometry.computeLayout(bay).forEach((pos: { y0: number; y1: number; off: number; w: number }, j: number) => {
        const it = p.design.secs[bay]?.[j], def = fitting(it?.k);
        if (!it || !def || !hasTrait(it.k, 'seated')) return;
        const x0 = left + pos.off, x1 = x0 + pos.w, seat = seatHeight(it.k, pos.y0, floor, stock), stands = pos.y0 + seat;
        const name = def.zone.label ?? def.name, at = p.mark + ' section ' + (bay + 1) + ': the ' + name.toLowerCase();
        const under = boards.some(b => b.stock === 'carcass' && Math.abs(b.y1 - stands) < TOUCH && b.x0 <= x0 + TOUCH && b.x1 >= x1 - TOUCH);
        if (!under) out.push({ id: 'fitting-seat:' + p.mark + ':' + bay + ':' + j, severity: 'critical', area: 'assembly', marks: [p.mark],
          message: at + ' stands on no board', rule: 'A cupboard or an appliance stands on the base or on a fixed shelf of its own',
          fix: 'Put a fixed shelf under it', at: { mark: p.mark } });
        const measured = mm(pos.y1 - stands), limit = mm(def.min);
        if (hasTrait(it.k, 'appliance') && measured < limit) out.push({ id: 'appliance-space:' + p.mark + ':' + bay + ':' + j, severity: 'critical', area: 'assembly', marks: [p.mark],
          message: at + ' has ' + measured + ' mm over its shelf', rule: 'Its space is at least ' + limit + ' mm high over the shelf it stands on',
          limit, measured, fix: 'Make its space ' + (limit - measured) + ' mm higher', at: { mark: p.mark } });
      });
      left += width + stock;
    });
  }
  return out;
};
