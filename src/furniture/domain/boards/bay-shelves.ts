import type { BoardRect } from '../geometry/shared-board-spans';
import { shelfContact } from '../geometry/wardrobe-rules/board-contact.js';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { interiorOf, type InteriorBoard } from '../interior/interior';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import { stocksOf } from '../../../catalogue/domain/materials/material-stocks';
import { SHELF_SPAN } from '../wardrobe/carcass';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { fittingMinHeightOf } from '../wardrobe/fitting-size-values';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { SHELF_THICKNESS } from './board-parameters';
import { resolveBoardStock } from '../make/stock-match';
import { hasStockBackedRole, wardrobeShelfThickness } from '../../../catalogue/domain/make/board-values';
import { fitPanelThickness } from '../make/panel-thickness';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Whether a piece's inside boards are cut from a stock it saved, so a new thickness is another stock of that board. */
export const insideStockBacked = (design: EditorDesign) => hasStockBackedRole(design, 'carcass') || hasStockBackedRole(design, 'shelf');

/** The thicknesses a piece's shelves may be cut from, whole millimetres, thinnest first: the stocks the business offers of
 * its board where the piece is cut from saved stock, else the thicknesses the span table lists (carcass.ts SHELF_SPAN); of
 * them, those the business allows a shelf. */
export const shelfStocks = (studioCtx: StudioContext, design: EditorDesign, materials: readonly BoardDecorSKU[]): number[] => (insideStockBacked(design)
  ? stocksOf(materials, resolveMaterials(design).carcassDecorId, 'carcass').map(stock => stock.thicknessMm)
  : Object.keys(SHELF_SPAN).map(Number)).filter(mm => !studioCtx.limits.refusal(studioCtx, 'shelfThickness', design, mm)).sort((a, b) => a - b);

/** `design` with every shelf cut `mm` thick, as its Size panel sets it; null where a stock of that thickness is not offered. */
export const withShelfThickness = <Design extends EditorDesign>(studioCtx: StudioContext, design: Design, mm: number, materials: readonly BoardDecorSKU[]): Design | null =>
  SHELF_THICKNESS.assign!(design, mm, studioCtx, insideStockBacked(design) ? { materials } : undefined) as Design | null;

const fine = (v: number) => Math.round(v * 1000) / 1000;

/**
 * `design` with every shelf in bay `bay` cut `mm` thick, so the shelves of one bay stay alike: its loose shelves and the
 * boards its open rooms bring with them, a thicker one left as it is. The board a product brings (over a stack of
 * drawers) is one of them only where `carries` says something stands on it. No board moves: a loose shelf grows up from
 * its underside, and the room standing on it (things on a shelf, clothes on a rail) gives up that much of its height. A
 * kitchen unit's shelves share one thickness, set on the piece. Null where a stock of that thickness is not offered, or
 * the bay has no room for it.
 */
export function withBayShelves<Design extends EditorDesign>(
  studioCtx: StudioContext, design: Design, bay: number, mm: number, materials: readonly BoardDecorSKU[], carries: (board: InteriorBoard) => boolean,
): Design | null {
  const backed = insideStockBacked(design);
  // A piece whose shelves are no boards of their own (a kitchen unit) reads its one thickness whatever a shelf asks for.
  const ownBoards = wardrobeShelfThickness(studioCtx, design, { thicknessMm: mm }) === mm / 10;
  if (!ownBoards) return withShelfThickness(studioCtx, design, mm, materials);
  const stock = backed ? resolveBoardStock(materials, resolveMaterials(design).carcassDecorId, mm, 'carcass') : undefined;
  if (stock?.ok === false) return null;
  const candidate = structuredClone(design), items = candidate.secs[bay] ?? [];
  const lay = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: bay, item: -1, divider: -1, space: null })).computeLayout(bay) as BoardRect[];
  for (const board of interiorOf(studioCtx, design)[bay]?.boards ?? []) {
    const loose = 'divider' in board.owner ? candidate.dividers[board.owner.divider] : undefined;
    const item = 'item' in board.owner ? items[board.owner.item] : undefined, part = loose ?? item, grows = fine(mm / 10 - (board.y1 - board.y0));
    if (!part || grows <= 0 || item && !hasTrait(item.k, 'opening') && !carries(board)) continue;
    part.thicknessMm = mm;
    if (stock) part.decorId = stock.value.id;
    else delete part.decorId;
    if (loose) items.forEach((over, j) => {
      const room = hasTrait(over.k, 'opening') || hasTrait(over.k, 'hanging');
      if (room && shelfContact(lay[j]!, board) === 'top' && over.h - grows >= fittingMinHeightOf(design, over.k)) over.h = fine(over.h - grows);
    });
  }
  return fitPanelThickness(studioCtx, design, candidate);
}
