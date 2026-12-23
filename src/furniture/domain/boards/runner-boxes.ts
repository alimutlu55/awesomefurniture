import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { DRAWER_BOX, drawerBoxMakingOf } from '../../../catalogue/domain/construction/drawer-box-methods';
import { pieceMethods, withMethod } from '../construction/piece-methods';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { runnerBoards, runnerProduct } from '../../../catalogue/domain/hardware/piece-runner';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import { stocksOf } from '../../../catalogue/domain/materials/material-stocks';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { DRAWER_THICKNESS } from './board-parameters';
import { drawerThicknessMm, hasCarcass } from '../../../catalogue/domain/make/board-values';
import { applyBoardMaterial } from './board-stock-selection';
import { drawerBoxMethod } from './drawer-box-corners';
import { ensureDrawerStock, soldForBoxes } from '../make/drawer-stock';

/**
 * The boxes a piece gets with a runner that does not carry the ones it has: the business's usual ones, or, for a runner that
 * takes thinner walls alone, boxes cut from the board it offers for that. Only what belongs to the boxes changes: their
 * board, its thickness and how they are put together.
 */

const offeredBoards = (studioCtx: StudioContext): readonly BoardDecorSKU[] => studioCtx.offered('materials').map(entry => entry.item);

/** The piece with nothing said of its drawer boxes. */
function withoutBoxes<D extends EditorDesign>(design: D): D {
  const { drawerThicknessMm: _mm, stockBacked, methods, ...construction } = constructionOf(design);
  const roles = stockBacked?.filter(role => role !== 'drawer'), ways = Object.fromEntries(Object.entries(methods ?? {}).filter(([family]) => family !== DRAWER_BOX.key));
  const next = { ...design, construction: constructionOf({ construction: { ...construction, methods: ways, ...(roles?.length ? { stockBacked: roles } : {}) } }) };
  if (!design.materials?.drawerDecorId) return next;
  const { drawerDecorId: _board, ...materials } = design.materials;
  return { ...next, materials };
}

/** The piece with the drawer boxes a new one of its kind gets from this business. */
export function usualBoxes<D extends EditorDesign>(studioCtx: StudioContext, design: D): D {
  const kind = furnitureTraits(design).key, { collections, parameters } = studioCtx.stamp, offered = offeredBoards(studioCtx);
  const method = studioCtx.defaultMethod(DRAWER_BOX.key, kind), board = collections.get('materials').defaultFor('drawers', kind), mm = parameters.get(DRAWER_THICKNESS.key).defaultFor(kind);
  let next = withoutBoxes(design);
  if (method !== undefined && pieceMethods(next)[DRAWER_BOX.key] !== method) next = withMethod(next, DRAWER_BOX.key, method);
  if (board !== undefined) { const cut = applyBoardMaterial(studioCtx, next, 'drawers', board, offered); if (cut.ok) next = cut.value; }
  if (mm !== undefined) next = (DRAWER_THICKNESS.assign!(next, mm, studioCtx, { materials: offered }) as D | null) ?? next;
  const ensured = ensureDrawerStock(studioCtx, next, offered);
  return ensured.ok ? ensured.value : next;
}

/**
 * The piece with boxes in a board its runner carries, joined in a way that holds one so thick, of what the business offers;
 * undefined where it offers none. A board sold for drawer boxes alone goes first, then the cabinet's own board, then any
 * other; of each the thickest; put together as the boxes are now where that way takes it.
 */
export function boxesCarried<D extends EditorDesign>(studioCtx: StudioContext, design: D): D | undefined {
  const offered = offeredBoards(studioCtx), bare = withoutBoxes(design), now = drawerBoxMethod(design), { wallMm: runner } = runnerBoards(runnerProduct(studioCtx, design));
  const own = new Set(stocksOf(offered, resolveMaterials(design).carcassDecorId, 'drawers').map(board => board.id));
  const rank = (board: BoardDecorSKU) => soldForBoxes(board) ? 0 : own.has(board.id) ? 1 : 2;
  const choices = [now, ...studioCtx.offeredMethods(DRAWER_BOX.key).map(method => method.key).filter(key => key !== now)].flatMap(method => {
    // The runner and the corners first: a piece with no drawer in it yet is held to neither by its limits.
    const built = withMethod(bare, DRAWER_BOX.key, method), ranges = [runner, drawerBoxMakingOf(method).wallMm], taken = new Map<number, boolean>();
    const takes = (mm: number) => {
      if (!taken.has(mm)) taken.set(mm, ranges.every(({ min, max }) => mm >= min && mm <= max) && !studioCtx.limits.refusal(studioCtx, DRAWER_THICKNESS.key, built, mm));
      return taken.get(mm)!;
    };
    return offered.filter(board => board.allowedZones.includes('drawers') && takes(board.thicknessMm)).map(board => ({ built, board }));
  });
  const best = choices.sort((a, b) => rank(a.board) - rank(b.board) || b.board.thicknessMm - a.board.thicknessMm)[0];
  const cut = best && applyBoardMaterial(studioCtx, best.built, 'drawers', best.board.id, offered);
  return cut?.ok ? cut.value : undefined;
}

/** A new piece with boxes its own runner carries: as they are where it does, else the business's usual ones or, where it takes
 * thinner walls alone, ones of a board it offers for that.
 * A business may start its pieces on a runner for thin walls and say nothing of the boxes. */
export function boxesForRunner<D extends EditorDesign>(studioCtx: StudioContext, design: D): D {
  if (!hasCarcass(design)) return design;
  const { min, max } = runnerBoards(runnerProduct(studioCtx, design)).wallMm;
  const carried = (of: D) => { const mm = drawerThicknessMm(studioCtx, of); return mm >= min && mm <= max; };
  if (carried(design)) return design;
  const usual = usualBoxes(studioCtx, design);
  return carried(usual) ? usual : boxesCarried(studioCtx, design) ?? design;
}
