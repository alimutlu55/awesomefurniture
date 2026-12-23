import { heightsAt } from '../../../../furniture/domain/boards/board-measures';
import { uprightLine } from '../../../../furniture/domain/boards/door-hinges';
import { makePlacedPiece } from '../../../../build/domain/make-parts';
import { HINGE_LEAST_EDGE } from '../../../../furniture/domain/wardrobe/hinge-rules';
import { mm } from '../../../../basics/domain/drawings/drawing';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * A door is held up to near its top: it stands no more than HINGE_LEAST_EDGE over the uprights in line at its hinge edge
 * (door-hinges.ts uprightLine). Hung by its lower part alone it leans out and sags. That much is a height a door of its own
 * would hang on, so more of it wants a board to hang from; how far a workshop goes in practice is theirs to say.
 */
export const doorHeld: Rule = (studioCtx: StudioContext, _input, pieces) => {
  const out: ManufacturingFinding[] = [];
  for (const p of pieces) {
    if (p.fixture || p.design.doors === 'none') continue;
    const made = makePlacedPiece(studioCtx, p, pieces), seen = new Set<number>();
    for (const f of made?.fittings ?? []) {
      const board = f.boards[0]!, door = made!.boards[board], post = made!.boards[f.boards[1] ?? -1];
      if (f.kind !== 'hinge' || seen.has(board) || !door || !post) continue;
      seen.add(board);
      const edge = heightsAt(door, f.at[0])[1], over = edge - Math.max(...uprightLine(made!.boards, post).map(u => u.b.y1));
      if (over <= HINGE_LEAST_EDGE) continue;
      out.push({ id: 'door-held:' + p.mark + ':' + board, severity: 'critical', area: 'assembly', marks: [p.mark],
        message: p.mark + ' ' + door.name + ' stands ' + mm(over) + ' mm over the board it hangs on', rule: 'A door stands at most ' + mm(HINGE_LEAST_EDGE) + ' mm over the board it hangs on',
        limit: mm(HINGE_LEAST_EDGE), measured: mm(over), fix: 'Put a shelf on the divider, or make the divider reach the top', at: { mark: p.mark, board } });
    }
  }
  return out;
};
