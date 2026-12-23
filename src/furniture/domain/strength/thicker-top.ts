import { type Board, cabinetBoards } from '../boards/cabinet-boards';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { withTop } from '../wardrobe/top-change';
import { topStocks } from '../../../catalogue/domain/wardrobe/top-stocks';
import { topThicknessMm } from '../wardrobe/top-values';
import { bayAt } from './contents';
import { NEAR } from '../../../checks/domain/physics/structure';
import { topBends, topUse } from './top-bending';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The thicker top a piece needs where its own does not hold what stands or sits on it (top-loads.ts): what a workshop does
 * before it puts in an upright. Read by a finding's fix (rules/engineering-pack.ts) and by the start of a new piece
 * (furniture/new-storage-piece.ts, furniture/preset-strength.ts). `y`: how high the piece is over the floor.
 */

/** The bays whose stretch of the top is over what it may bear, or near it. `cutMm`: were the top cut that thick, which moves
 * none of its uprights: asked before the piece is made so (`withTop`), which is far more work. */
function weakTopBays(studioCtx: StudioContext, design: EditorDesign, y: number, boards: readonly Board[], cutMm?: number): ReadonlySet<number> {
  const cut = cutMm === undefined ? boards : boards.map(b => b.name === 'Top' ? { ...b, cut: { ...b.cut, thickness: cutMm / 10 } } : b);
  return new Set(topBends(studioCtx, design, cut, y).filter(b => topUse(b) > NEAR).map(b => bayAt(studioCtx, design, (b.run.x0 + b.run.x1) / 2)));
}
const thickerStocks = (studioCtx: StudioContext, design: EditorDesign) => topStocks(studioCtx, design).filter(mm => mm > topThicknessMm(studioCtx, design));
/** The piece under a top this thick, where its material is sold in it and the inside gives it room. */
function under(studioCtx: StudioContext, design: EditorDesign, thicknessMm: number): EditorDesign | null {
  const next = withTop(studioCtx, design, { thicknessMm });
  return 'design' in next ? next.design : null;
}

/** `design` under the thinnest top that holds what is on it; null where none it may have does, or its own holds already. */
export function thickerTop(studioCtx: StudioContext, design: EditorDesign, y = 0): EditorDesign | null {
  const boards = cabinetBoards(studioCtx, design);
  if (!weakTopBays(studioCtx, design, y, boards).size) return null;
  for (const mm of thickerStocks(studioCtx, design)) {
    const next = weakTopBays(studioCtx, design, y, boards, mm).size ? null : under(studioCtx, design, mm);
    if (next) return next;
  }
  return null;
}

/** The thickest top the piece may have, and the bays still too wide for it: an upright has to stand in them. */
function thickestTop(studioCtx: StudioContext, design: EditorDesign, y: number, boards: readonly Board[]) {
  for (const mm of thickerStocks(studioCtx, design).reverse()) {
    const next = under(studioCtx, design, mm);
    if (next) return { design: next, weak: weakTopBays(studioCtx, design, y, boards, mm) };
  }
  return { design, weak: weakTopBays(studioCtx, design, y, boards) };
}
/** The bays too wide for any top the piece may have. */
export function baysPastAnyTop(studioCtx: StudioContext, design: EditorDesign, y = 0): ReadonlySet<number> {
  const boards = cabinetBoards(studioCtx, design), weak = weakTopBays(studioCtx, design, y, boards);
  return !weak.size ? weak : thickerTop(studioCtx, design, y) ? new Set() : thickestTop(studioCtx, design, y, boards).weak;
}
/** `design` with a top that holds what is on it: its own, else the thinnest that does, else the thickest it may have. */
export function withStrongTop(studioCtx: StudioContext, design: EditorDesign, y = 0): EditorDesign {
  const boards = cabinetBoards(studioCtx, design);
  return !weakTopBays(studioCtx, design, y, boards).size ? design : thickerTop(studioCtx, design, y) ?? thickestTop(studioCtx, design, y, boards).design;
}
