import { type Board, cabinetBoards } from '../../drawings/cabinet-boards';
import { shelfStocks, withBayShelves } from '../../make/bay-shelves';
import { shelfSpanFor } from '../../wardrobe/carcass';
import type { EditorDesign } from '../../wardrobe/editor-design';
import { bayAt, bayExtents, piecesContents } from './contents';
import { type ShelfLoad, shelfLoads } from './shelf-loads';
import { NEAR } from './structure';

import type { StudioContext } from '../../catalog/studio-context';
/**
 * The thicker board a bay's shelves need when one of them bends too far: what a workshop does before it puts in an
 * upright. Read by a finding's fix (rules/engineering-pack.ts) and by Auto design, which gives a bay it planned the
 * boards its things need (application/commands/layout-commands.ts).
 */

/** Two boards nearer than this are the same one, centimetres. */
const SAME = .05;

/** Every loaded shelf of a design standing alone: its board, and the bay it is in. */
function shelvesByBay(studioCtx: StudioContext, design: EditorDesign): (Omit<ShelfLoad, 'board'> & { readonly board: Board; readonly bay: number })[] {
  const boards = cabinetBoards(studioCtx, design), contents = piecesContents(studioCtx, design, boards);
  return shelfLoads(studioCtx, design, boards, contents).map(load => {
    const board = boards[load.board]!;
    return { ...load, board, bay: bayAt(studioCtx, design, (board.x0 + board.x1) / 2) };
  });
}

/** Whether the shelves of bay `bay` hold what stands on them: none over its limit or near it, or longer than its board may
 * span (carcass.ts SHELF_SPAN). */
export const shelvesHold = (studioCtx: StudioContext, design: EditorDesign, bay: number): boolean => shelvesByBay(studioCtx, design)
  .every(s => s.bay !== bay || s.sag <= s.limit * NEAR && s.span <= shelfSpanFor(s.board.cut.thickness));

/** `design` with the shelves of bay `bay` cut from the thinnest stock that holds what stands on them; null where no
 * stock the business allows does, or the bay has no room for it. */
export function thickerShelves<Design extends EditorDesign>(studioCtx: StudioContext, design: Design, bay: number): Design | null {
  const materials = studioCtx.offered('materials').map(entry => entry.item), left = bayExtents(studioCtx, design)[bay]?.x0 ?? 0;
  const loaded = shelvesByBay(studioCtx, design).filter(s => s.bay === bay).map(s => s.board);
  const carries = (q: { readonly x0: number; readonly x1: number; readonly y0: number }) =>
    loaded.some(b => Math.abs(b.y0 - q.y0) < SAME && b.x0 < left + q.x1 - SAME && b.x1 > left + q.x0 + SAME);
  for (const mm of shelfStocks(design, materials)) {
    if (studioCtx.limits.refusal(studioCtx, 'shelfThickness', design, mm)) continue;
    const cut = withBayShelves(studioCtx, design, bay, mm, materials, carries);
    if (cut && shelvesHold(studioCtx, cut, bay)) return cut;
  }
  return null;
}

/** `design` with thicker shelves in every bay (or bay `only`) where one bends past its limit and a thicker board holds it. */
export function withStrongShelves<Design extends EditorDesign>(studioCtx: StudioContext, design: Design, only?: number): Design {
  const over = new Set(shelvesByBay(studioCtx, design).filter(s => s.sag > s.limit).map(s => s.bay));
  return [...over].filter(bay => only === undefined || bay === only).reduce((piece, bay) => thickerShelves(studioCtx, piece, bay) ?? piece, design);
}
