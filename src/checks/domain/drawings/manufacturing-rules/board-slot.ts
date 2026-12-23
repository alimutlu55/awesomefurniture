import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { fitting } from '../../../../design/domain/wardrobe/fittings';
import { mm } from '../../../../basics/domain/drawings/drawing';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** Less than this apart is one board on another, not a slot. Centimetres. */
const TOUCH = .1;
/** Two boards share a slot when they lie over each other by more than this each way. Centimetres. */
const SHARED = 5;

/**
 * No slot between two boards: two shelf boards inside a piece (a fitting's own board or one put in by hand), one over
 * the other, stand either on each other or far enough apart to hold something. The piece's top and base are left out:
 * how close a fitting comes to a stepped or sloped top is the shape's own matter. The least a space is good for is the registry's own, the lowest free space
 * (`void`, fittings.ts). A slot comes from two fittings left a little apart: each gets its own board (shared-board-spans.ts
 * `fittingPanels`), so the piece is cut with a board too many and a gap nothing goes in. It can be built, so this is a
 * warning; closing the gap (an edge moved onto the other board) makes them one board.
 */
export const boardSlot: Rule = (studioCtx: StudioContext, _input, pieces) => {
  const out: ManufacturingFinding[] = [], least = fitting('void')!.min;
  for (const p of pieces) {
    if (p.fixture || !p.design.secs?.length) continue;
    const flat = pieceBoards(studioCtx, p, pieces).filter(b => b.role === 'shelf' && b.stock === 'carcass' && !b.outline && b.y1 - b.y0 < Math.min(b.x1 - b.x0, b.z1 - b.z0));
    flat.forEach((under, i) => flat.forEach((over, j) => {
      const gap = over.y0 - under.y1;
      if (i === j || gap <= TOUCH || gap >= least - TOUCH) return;
      if (Math.min(under.x1, over.x1) - Math.max(under.x0, over.x0) < SHARED || Math.min(under.z1, over.z1) - Math.max(under.z0, over.z0) < SHARED) return;
      // Only the two that face each other: a third board between them makes two slots of its own.
      if (flat.some((b, k) => k !== i && k !== j && b.y0 >= under.y1 - TOUCH && b.y1 <= over.y0 + TOUCH && b.x0 < Math.min(under.x1, over.x1) && b.x1 > Math.max(under.x0, over.x0))) return;
      out.push({ id: 'board-slot:' + p.mark + ':' + i + ':' + j, severity: 'warning', area: 'assembly', marks: [p.mark],
        message: p.mark + ': two boards ' + mm(gap) + ' mm apart, ' + mm(under.y1) + ' mm up', rule: 'Two boards stand on each other or at least ' + mm(least) + ' mm apart',
        limit: mm(least), measured: mm(gap), fix: 'Close the gap: move the edge of the fitting above or below onto the other board', at: { mark: p.mark } });
    }));
  }
  return out;
};
