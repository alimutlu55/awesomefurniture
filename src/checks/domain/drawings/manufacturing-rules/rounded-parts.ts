import { decorOf } from '../../../../furniture/domain/boards/board-decor';
import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import type { ManufacturingFinding } from '../manufacturing-validation';
import { cornerProblem } from '../../../../furniture/domain/geometry/wardrobe-rules/corner-fit';
import { contourProblems, tapeMmOf } from '../../../../build/domain/contour-parts';
import { formedProduction } from '../../../../build/domain/formed-parts';
import { param } from '../../../../furniture/domain/construction/parameters';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * D14: a piece's rounded parts are issued only when a workshop can make them from what
 * it is given. Critical, so the export fails closed and the assembly gate holds:
 *
 * - a formed corner whose method gives no complete production data (no rounded method, a curve the method does not make,
 *   an inner face bent tighter than the method's least radius, layers that do not make up the board);
 * - a saved corner the piece cannot round as it stands now (a partition or a fitting moved into the curve since);
 * - a contour tighter than the client's edgebander tapes, on a taped corner.
 */
export const roundedParts: Rule = (studioCtx: StudioContext, _input, pieces) => pieces.flatMap(piece => {
  if (piece.fixture) return [];
  const { design, mark } = piece, out: ManufacturingFinding[] = [];
  const saved = design.corners, problem = saved ? cornerProblem(studioCtx, design, saved) : null;
  if (problem) out.push({ id: `rounded-corner:${mark}`, severity: 'critical', area: 'assembly', marks: [mark],
    message: `${mark}: ${problem}`, rule: 'A rounded corner is built only where the piece can take it' });
  pieceBoards(studioCtx, piece, pieces).forEach((b, i) => {
    if (b.form) {
      const made = formedProduction(studioCtx, b, design);
      const gaps = made ? made.gaps : ['the piece has no method that forms a corner'];
      for (const gap of gaps) out.push({ id: `formed:${mark}:${i}:${gap}`, severity: 'critical', area: 'assembly', marks: [mark],
        message: `${mark} ${b.name}: ${gap}`, rule: 'A formed part has complete production data before manufacture' });
    }
    if (b.contour) for (const text of contourProblems(b, tapeMmOf(studioCtx, decorOf(studioCtx, b, design)), param(studioCtx, design, 'contourLeastRadius'))) {
      out.push({ id: `contour:${mark}:${i}`, severity: 'critical', area: 'assembly', marks: [mark],
        message: `${mark} ${text}`, rule: 'A rounded edge is no tighter than the edgebander tapes' });
    }
  });
  return out;
});
