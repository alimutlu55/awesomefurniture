import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { MAX_LEAVES } from '../../../../design/domain/wardrobe/front-settings';
import { DOOR_LIMITS } from '../../../../furniture/domain/wardrobe/door-leaf';
import { HINGE_LEAST_EDGE } from '../../../../furniture/domain/wardrobe/hinge-rules';
import { mm } from '../../../../basics/domain/drawings/drawing';
import { piecefronts, isFrontBoard } from '../../../../furniture/domain/drawings/fronts';
import { cornerFaceWidths } from '../../../../furniture/domain/boards/corner-widths';
import type { PlacedPiece } from '../../../../furniture/domain/placed-piece';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** The fewest equal leaves within the limit, and the size of each, in mm. */
const split = (size: number, limit: number) => { const n = Math.ceil(size / limit); return { n, each: Math.round(size / n) }; };

/**
 * Hinged door leaf size (D1): every hinged leaf, as it is cut, at most DOOR_LIMITS wide and tall, and tall enough for
 * its two hinges (hinge-rules.ts HINGE_LEAST_EDGE): on a wardrobe, a storage piece and every kitchen unit alike. The editor
 * hangs no door shorter than that; one a design already has is advice, as the piece still builds. An appliance's door
 * (a fridge's) is the maker's, not checked here.
 */
export const leafSize: Rule = (studioCtx: StudioContext, _input, pieces) => pieces.flatMap(p => leafSizeOf(studioCtx, p, pieces));
/** The same of one piece among the others. */
export function leafSizeOf(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]): ManufacturingFinding[] {
  if (p.fixture) return [];
  const out: ManufacturingFinding[] = [];
  const faces = cornerFaceWidths(studioCtx, p, pieces), boards = pieceBoards(studioCtx, p, pieces);
  for (const f of piecefronts(studioCtx, p.design, faces).fronts) {
    if (f.opens !== 'side' || f.label || f.own) continue;
    const board = boards.findIndex(b => (b.stock === 'door' || b.stock === 'front') && isFrontBoard(f, b)), b = boards[board];
    if (!b) continue;
    const tall = mm(b.y1 - b.y0), least = mm(HINGE_LEAST_EDGE);
    if (tall < least) out.push({ id: 'leaf-short:' + p.mark + ':' + board, severity: 'warning', area: 'assembly', marks: [p.mark],
      message: p.mark + ' ' + b.name + ' is ' + tall + ' mm tall', rule: 'A hinged leaf is at least ' + least + ' mm tall: its two hinges need that much edge',
      limit: least, measured: tall, fix: 'Take the door off, or join it with the space beside it', at: { mark: p.mark, board } });
    const sizes = [['width', mm(b.x1 - b.x0), mm(DOOR_LIMITS.width), ' wide'], ['height', mm(b.y1 - b.y0), mm(DOOR_LIMITS.height), ' tall']] as const;
    for (const [side, measured, limit, word] of sizes) {
      if (measured <= limit) continue;
      // An opening hangs at most MAX_LEAVES leaves side by side, each on a board: a wider one needs a partition.
      const { n, each } = split(measured, limit), parted = side === 'width' && n * (f.of ?? 1) > MAX_LEAVES;
      out.push({ id: 'leaf-' + side + ':' + p.mark + ':' + board, severity: 'critical', area: 'assembly', marks: [p.mark],
        message: p.mark + ' ' + b.name + ' is ' + measured + ' mm' + word, rule: 'A hinged leaf is at most ' + limit + ' mm' + word,
        limit, measured, at: { mark: p.mark, board }, ...(parted ? { fix: 'Add a partition', partition: { clears: 'leaf-width', only: true } as const }
          : { fix: 'Split into ' + n + ' leaves of ' + each + ' mm' + (side === 'height' ? ' high' : '') }) });
    }
  }
  return out;
}
