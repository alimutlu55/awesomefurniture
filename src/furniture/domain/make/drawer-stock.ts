import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import type { ConfiguredMaterialsState } from '../../../design/domain/wardrobe/material-choices';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { rangeForParameter } from '../construction/parameter-limits';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { findDecor } from '../../../catalogue/domain/materials/decor-catalog';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import { stocksOf } from '../../../catalogue/domain/materials/material-stocks';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { DEFAULT_BOARD_MM, DRAWER_WALL_MM } from '../../../design/domain/make/board-stock';
import { drawerThicknessMm, hasCarcass, hasDrawers, hasStockBackedRole, savedDrawerThicknessMm } from '../../../catalogue/domain/make/board-values';
import { withStockBackedRole } from '../../../design/domain/make/make-construction';
import { resolveBoardStock, type BoardStockResult } from './stock-match';

/** The range the walls of a piece's drawer boxes may take, as `parameterRange(design, 'drawerThickness')` gives it. */
export const drawerWallRange = (studioCtx: StudioContext, design: EditorDesign) =>
  rangeForParameter(studioCtx, { boards: ['drawer-box'], platform: DRAWER_WALL_MM, unit: 'mm' }, design);

/** The boards of `items` a piece's drawer boxes may be cut from: sold for drawers, in a thickness its runners and joints
 * take. Finish offers these, so nothing in its list is refused for being too thick or too thin. */
export function drawerBoards(studioCtx: StudioContext, design: EditorDesign, items: readonly BoardDecorSKU[]): BoardDecorSKU[] {
  const { min, max } = drawerWallRange(studioCtx, design);
  return items.filter(item => item.allowedZones.includes('drawers') && item.thicknessMm >= min && item.thicknessMm <= max);
}

/** A board sold for the boxes of drawers and nothing else (plywood): no part of a cabinet's finish. */
export const soldForBoxes = (board: Pick<BoardDecorSKU, 'allowedZones'>): boolean => board.allowedZones.every(zone => zone === 'drawers');

/** The board of the piece's drawer boxes, where it is one for them alone. */
export function boxesOwnBoard(studioCtx: StudioContext, design: EditorDesign): string | undefined {
  const id = design.materials?.drawerDecorId, board = id === undefined ? undefined : findDecor(studioCtx, id);
  return board && soldForBoxes(board) ? id : undefined;
}
/** And the board they stay in when the piece is finished in `finish`, one its runners do not carry; undefined where they
 * take the finish like the rest. */
export function boxesStayIn(studioCtx: StudioContext, design: EditorDesign, finish: string): string | undefined {
  const own = boxesOwnBoard(studioCtx, design), board = findDecor(studioCtx, finish);
  return own && board && !drawerBoards(studioCtx, design, [board]).length ? own : undefined;
}

export interface InheritedDrawerResolution {
  readonly drawerDecorId: string | undefined;
  readonly addDrawerRole: boolean;
}

/**
 * Resolve drawer stock when a piece's carcass material or thickness changes.
 * Preserves any explicit `drawerDecorId`; otherwise allows inheriting `carcass` only if `carcass` is
 * eligible for `'drawers'` and within the B07 drawer range. If the cabinet has drawers and `carcass`
 * cannot serve them, resolves an offered drawer-compatible sibling at the existing drawer thickness or fails.
 */
export function resolveInheritedDrawerStock(
  studioCtx: StudioContext,
  design: EditorDesign,
  carcass: BoardDecorSKU,
  materials: ConfiguredMaterialsState,
  offered: readonly BoardDecorSKU[], options: { readonly requireForDrawers?: boolean } = {},
): BoardStockResult<InheritedDrawerResolution> {
  if (materials.drawerDecorId) {
    return { ok: true, value: { drawerDecorId: materials.drawerDecorId, addDrawerRole: false } };
  }
  const drawerRange = drawerWallRange(studioCtx, design);
  const savedDrawerMm = savedDrawerThicknessMm(design);
  if (hasStockBackedRole(design, 'drawer') && savedDrawerMm !== undefined) {
    const drawerStock = resolveBoardStock(offered, carcass.id, savedDrawerMm, 'drawers');
    if (drawerStock.ok === false) return drawerStock;
    if (drawerStock.value.thicknessMm < drawerRange.min || drawerStock.value.thicknessMm > drawerRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `drawerThickness ${drawerStock.value.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
      };
    }
    return {
      ok: true,
      value: {
        drawerDecorId: drawerStock.value.id === carcass.id ? undefined : drawerStock.value.id,
        addDrawerRole: false,
      },
    };
  }
  const carcassFitsDrawers = carcass.allowedZones.includes('drawers')
    && carcass.thicknessMm >= drawerRange.min && carcass.thicknessMm <= drawerRange.max;
  if (carcassFitsDrawers) {
    return { ok: true, value: { drawerDecorId: undefined, addDrawerRole: false } };
  }
  if (!options.requireForDrawers && !hasDrawers(design)) {
    return { ok: true, value: { drawerDecorId: undefined, addDrawerRole: false } };
  }
  const targetMm = drawerThicknessMm(studioCtx, design);
  let sibling = resolveBoardStock(offered, carcass.id, targetMm, 'drawers');
  if (sibling.ok === false && targetMm !== DEFAULT_BOARD_MM) {
    sibling = resolveBoardStock(offered, carcass.id, DEFAULT_BOARD_MM, 'drawers');
  }
  if (sibling.ok === false) {
    const anyDrawerSibling = stocksOf(offered, carcass.id, 'drawers')[0];
    if (anyDrawerSibling && (anyDrawerSibling.thicknessMm < drawerRange.min || anyDrawerSibling.thicknessMm > drawerRange.max)) {
      return {
        ok: false, reason: 'outside-range',
        message: `drawerThickness ${anyDrawerSibling.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
      };
    }
    return {
      ok: false, reason: 'missing-stock',
      message: `${carcass.name} is not eligible for drawers and has no offered drawer-compatible sibling`,
    };
  }
  if (sibling.value.thicknessMm < drawerRange.min || sibling.value.thicknessMm > drawerRange.max) {
    return {
      ok: false, reason: 'outside-range',
      message: `drawerThickness ${sibling.value.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
    };
  }
  return { ok: true, value: { drawerDecorId: sibling.value.id, addDrawerRole: true } };
}

/**
 * Ensure a stock-backed cabinet has eligible drawer stock before adding a drawer fitting.
 * Returns the updated design (resolving an offered drawer sibling if carcass is carcass-only) or a rejection.
 */
export function ensureDrawerStock<D extends EditorDesign>(
  studioCtx: StudioContext,
  design: D, offered: readonly BoardDecorSKU[],
): BoardStockResult<D> {
  if (!hasCarcass(design)) return { ok: true, value: design };
  const materials = { ...resolveMaterials(design) };
  if (materials.drawerDecorId) return { ok: true, value: design };
  const carcass = offered.find(item => item.id === materials.carcassDecorId);
  if (!carcass) return { ok: true, value: design };
  const res = resolveInheritedDrawerStock(studioCtx, design, carcass, materials, offered, { requireForDrawers: true });
  if (res.ok === false) return res;
  if (!res.value.drawerDecorId) return { ok: true, value: design };
  materials.drawerDecorId = res.value.drawerDecorId;
  const now = constructionOf(design);
  const nextStockBacked = res.value.addDrawerRole ? withStockBackedRole(now.stockBacked, 'drawer') : now.stockBacked;
  return {
    ok: true,
    value: {
      ...design,
      materials,
      construction: constructionOf({ construction: { ...now, ...(nextStockBacked ? { stockBacked: nextStockBacked } : {}) } }),
    },
  };
}
