import { clearSpan } from '../../../../furniture/domain/strength/clear-span';
import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { shelfSpanFor } from '../../../../furniture/domain/wardrobe/carcass';
import { mm } from '../../../../basics/domain/drawings/drawing';
import type { PlacedPiece } from '../../../../furniture/domain/placed-piece';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** The board a shelf that is too long could be made of instead (D2). Centimetres. */
const THICK = 2.5;

/**
 * Shelf span (D2): every shelf and fixed shelf, its clear run between the boards that carry it, at most the span its
 * board thickness takes (SHELF_SPAN). A wall shelf on its brackets is not a cabinet shelf and is not checked.
 */
export const shelfSpan: Rule = (studioCtx: StudioContext, _input, pieces) => pieces.flatMap(p => shelfSpanOf(studioCtx, p, pieces));
/** The same of one piece among the others. */
export function shelfSpanOf(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[]): ManufacturingFinding[] {
  if (p.fixture) return [];
  const boards = pieceBoards(studioCtx, p, pieces);
  return boards.flatMap((b, board): ManufacturingFinding[] => {
    if (b.name !== 'Shelf') return [];
    const measured = mm(clearSpan(b, boards)), limit = mm(shelfSpanFor(b.cut.thickness)), thickness = mm(b.cut.thickness);
    if (measured <= limit) return [];
    const thicker = thickness < mm(THICK) && measured <= mm(shelfSpanFor(THICK));
    return [{ id: 'shelf-span:' + p.mark + ':' + board, severity: 'critical', area: 'assembly', marks: [p.mark],
      message: p.mark + ' ' + b.name + ' spans ' + measured + ' mm', rule: 'Shelves of ' + thickness + ' mm board span at most ' + limit + ' mm between supports',
      limit, measured, fix: thicker ? 'Use ' + mm(THICK) + ' mm board' : 'Add a partition', partition: { clears: 'shelf-span', only: !thicker }, at: { mark: p.mark, board } }];
  });
}
