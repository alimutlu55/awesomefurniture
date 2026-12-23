import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { defineParameter, type ParameterAssignContext, type ParameterDesign } from '../construction/parameter-registry';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { plinthOf, supportsNailedBack } from '../wardrobe/carcass';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { fittingHeightsOf } from '../wardrobe/fitting-size-values';
import { BOARD_MM, DRAWER_WALL_MM, validBoardMillimetres, validDrawerWallMillimetres } from '../../../design/domain/make/board-stock';
import { withPartStocks } from './board-stock-selection';
import {
  carcassFallbackMm, carcassThicknessMm, drawerFallbackMm, hasCarcass, hasStockBackedRole, savedCarcassThicknessMm,
  savedDrawerThicknessMm, savedShelfThicknessMm, shelfFallbackMm,
} from '../../../catalogue/domain/make/board-values';
import { resolveInheritedDrawerStock } from '../make/drawer-stock';
import { withStockBackedRole } from '../../../design/domain/make/make-construction';
import { fitPanelThickness } from '../make/panel-thickness';
import { resolveBoardStock } from '../make/stock-match';
import { keepDoorsEqual } from '../wardrobe/equal-doors';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Board stock thicknesses as parameters, saved under `design.construction` in whole millimetres.
 * When `context.materials` is supplied (stamping and studio stock-backed edits), choosing a thickness
 * swaps the zone's material SKU within its board family (`stocksOf`) and leaves fronts and backing intact.
 */

const roundCm = (v: number) => Math.round(v * 100) / 100;

/** Refit kitchen interior fittings when carcass board thickness changes so fitting heights and board geometry agree. */
function fitKitchenCarcassThickness(studioCtx: StudioContext, before: ParameterDesign, candidate: ParameterDesign, panelThicknessMm: number): ParameterDesign | null {
  const nextStock = panelThicknessMm / 10;
  const oldStock = carcassThicknessMm(studioCtx, before) / 10;
  const lift = plinthOf(candidate);
  const nextInside = roundCm(candidate.h - lift - 2 * nextStock);
  const oldInside = roundCm(before.h - plinthOf(before) - 2 * oldStock);
  if (nextInside <= 0 || candidate.w - (candidate.n + 1) * nextStock <= 0) return null;

  const secs = candidate.secs.map((items, bay) => {
    if (bay >= candidate.n || !items.length) return items;
    const total = roundCm(items.reduce((sum, item) => sum + item.h, 0));
    // Only rescale bays whose fittings filled the prior clear opening or now overflow the smaller opening.
    if (Math.abs(total - oldInside) > .05 && total <= nextInside + .001) return items;
    // Each fitting's heights are the candidate piece's own (wardrobe/fitting-size-values.ts).
    const limits = items.map(item => fitting(item.k) ? fittingHeightsOf(candidate, item.k) : undefined);
    const fixedFlags = limits.map(limit => !!limit && limit.min === limit.max);
    const fixedHeight = items.reduce((sum, item, idx) => sum + (fixedFlags[idx] ? item.h : 0), 0);
    const flexTotal = items.reduce((sum, item, idx) => sum + (fixedFlags[idx] ? 0 : item.h), 0);
    const flexTarget = roundCm(nextInside - fixedHeight);
    if (flexTotal <= 0) return total <= nextInside + .001 ? items : null;
    if (flexTarget <= 0) return null;

    const lastFlex = fixedFlags.lastIndexOf(false);
    let used = 0;
    const nextItems = items.map((item, idx) => {
      if (fixedFlags[idx]) return item;
      const h = idx === lastFlex ? roundCm(flexTarget - used) : roundCm(flexTarget * item.h / flexTotal);
      used = roundCm(used + h);
      return { ...item, h };
    });
    for (const [idx, item] of nextItems.entries()) {
      const limit = limits[idx];
      if (limit && (item.h < limit.min - .001 || item.h > limit.max + .001)) return null;
    }
    return nextItems;
  });
  if (secs.some(bay => bay === null)) return null;
  return { ...candidate, secs: secs as ParameterDesign['secs'] };
}

export const CARCASS_THICKNESS = defineParameter({
  key: 'carcassThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece'], group: 'carcass', label: 'Panel thickness',
  help: 'How thick the board stock for the sides, top, base and partitions is.',
  boards: ['side', 'partition', 'top', 'base'], stock: 'carcass',
  saved: savedCarcassThicknessMm,
  unsaved: 'The carcass material\'s stock thickness.',
  fallback: (design, studioCtx) => carcassFallbackMm(studioCtx, design),
  assign: (design, panelThicknessMm, studioCtx: StudioContext, context?: ParameterAssignContext) => {
    if (!hasCarcass(design) || !validBoardMillimetres(panelThicknessMm)) return null;
    let candidate = structuredClone(design);
    const now = constructionOf(design);
    const carcassStockBacked = !!context?.materials || hasStockBackedRole(design, 'carcass');
    const shelfStockBacked = hasStockBackedRole(design, 'shelf');
    const preserveShelves = carcassStockBacked || shelfStockBacked;
    const preservedShelfMm = preserveShelves && now.shelfThicknessMm !== undefined ? now.shelfThicknessMm : undefined;

    let addDrawerRole = false;
    if (context?.materials) {
      const materials = { ...resolveMaterials(candidate) };
      const stock = resolveBoardStock(context.materials, materials.carcassDecorId, panelThicknessMm, 'carcass');
      if (stock.ok === false) {
        context.onReject?.(stock.reason, stock.message);
        return null;
      }
      materials.carcassDecorId = stock.value.id;
      if (preservedShelfMm !== undefined) {
        const shelfStock = resolveBoardStock(context.materials, stock.value.id, preservedShelfMm, 'carcass');
        if (shelfStock.ok === false) {
          context.onReject?.(shelfStock.reason, shelfStock.message);
          return null;
        }
        if (shelfStock.value.id === stock.value.id) delete materials.shelfDecorId;
        else materials.shelfDecorId = shelfStock.value.id;
      } else {
        delete materials.shelfDecorId;
      }
      const drawerRes = resolveInheritedDrawerStock(studioCtx, design, stock.value, materials, context.materials);
      if (drawerRes.ok === false) {
        context.onReject?.(drawerRes.reason, drawerRes.message);
        return null;
      }
      if (drawerRes.value.drawerDecorId) materials.drawerDecorId = drawerRes.value.drawerDecorId;
      addDrawerRole = drawerRes.value.addDrawerRole;
      if (materials.linkedDecors && materials.carcassDecorId !== materials.frontDecorId) materials.linkedDecors = false;
      candidate.materials = materials;
      // Parts given their own thickness before the carcass was stock-backed save their stock now (B72).
      const parts = withPartStocks(studioCtx, candidate, context.materials);
      if (parts.ok === false) {
        context.onReject?.(parts.reason, parts.message);
        return null;
      }
      candidate = parts.value;
    } else if (preserveShelves && preservedShelfMm === undefined && candidate.materials?.shelfDecorId) {
      const materials = { ...candidate.materials };
      delete materials.shelfDecorId;
      candidate.materials = materials;
    }

    let nextStockBacked = carcassStockBacked ? withStockBackedRole(now.stockBacked, 'carcass') : now.stockBacked;
    if (addDrawerRole) nextStockBacked = withStockBackedRole(nextStockBacked, 'drawer');
    candidate.construction = constructionOf({
      construction: {
        ...now,
        panelThicknessMm,
        shelfThicknessMm: preservedShelfMm,
        stockBacked: nextStockBacked,
      },
    });
    if (!isKitchen(candidate) && !supportsNailedBack(studioCtx, candidate)) {
      candidate.construction = { ...candidate.construction, back: 'grooved' };
    }
    if (!isKitchen(candidate) && !preserveShelves) {
      for (const board of [...candidate.dividers, ...candidate.secs.flat()]) {
        delete board.thicknessMm;
        delete board.decorId;
      }
    }
    if (JSON.stringify(candidate) === JSON.stringify(design)) return candidate;
    const fitted = isKitchen(candidate)
      ? fitKitchenCarcassThickness(studioCtx, design, candidate, panelThicknessMm)
      : fitPanelThickness(studioCtx, design, candidate);
    if (!fitted) context?.onReject?.('does-not-fit', `carcassThickness ${panelThicknessMm} mm does not fit the piece`);
    // Boards of another thickness move an end door by more than a middle one: doors that were equal are set out again.
    return fitted && { ...fitted, ...keepDoorsEqual(studioCtx, design, fitted) };
  },
  appliesTo: hasCarcass,
});

/** A shelf or divider can set its own thickness (`thicknessMm`): a local override of this value, checked against the same range. */
export const SHELF_THICKNESS = defineParameter({
  key: 'shelfThickness', unit: 'mm', platform: BOARD_MM, levels: ['business', 'piece', 'part'], group: 'carcass', label: 'Shelf and divider thickness',
  help: 'How thick the shelves and dividers inside the piece are, unless one is set on its own.',
  boards: ['shelf'], stock: 'shelf',
  saved: savedShelfThicknessMm,
  unsaved: 'The carcass board\'s thickness, or the shelf material\'s stock.',
  fallback: (design, studioCtx) => shelfFallbackMm(studioCtx, design),
  assign: (design, shelfThicknessMm, studioCtx: StudioContext, context?: ParameterAssignContext) => {
    if (!hasCarcass(design) || !validBoardMillimetres(shelfThicknessMm)) return null;
    const now = constructionOf(design);
    const carcassMm = carcassThicknessMm(studioCtx, design);
    const shelfStockBacked = !!context?.materials || hasStockBackedRole(design, 'shelf');
    let candidate = structuredClone(design);
    if (context?.materials) {
      const materials = { ...resolveMaterials(candidate) };
      const stock = resolveBoardStock(context.materials, materials.carcassDecorId, shelfThicknessMm, 'carcass');
      if (stock.ok === false) {
        context.onReject?.(stock.reason, stock.message);
        return null;
      }
      if (stock.value.id === materials.carcassDecorId) delete materials.shelfDecorId;
      else materials.shelfDecorId = stock.value.id;
      candidate.materials = materials;
      // Parts given their own thickness before the shelves were stock-backed save their stock now (B72).
      const parts = withPartStocks(studioCtx, candidate, context.materials);
      if (parts.ok === false) {
        context.onReject?.(parts.reason, parts.message);
        return null;
      }
      candidate = parts.value;
    }
    const nextStockBacked = shelfStockBacked ? withStockBackedRole(now.stockBacked, 'shelf') : now.stockBacked;
    const construction = constructionOf({
      construction: {
        ...now,
        shelfThicknessMm: !shelfStockBacked && shelfThicknessMm === carcassMm ? undefined : shelfThicknessMm,
        ...(nextStockBacked ? { stockBacked: nextStockBacked } : {}),
      },
    });
    candidate.construction = construction;
    if (JSON.stringify(candidate) === JSON.stringify(design)) return candidate;
    if (isKitchen(candidate)) return candidate;
    const fitted = fitPanelThickness(studioCtx, design, candidate);
    if (!fitted) context?.onReject?.('does-not-fit', `shelfThickness ${shelfThicknessMm} mm does not fit the piece`);
    return fitted;
  },
  appliesTo: hasCarcass,
});

export const DRAWER_THICKNESS = defineParameter({
  key: 'drawerThickness', unit: 'mm', platform: DRAWER_WALL_MM, levels: ['business', 'piece'], group: 'carcass', label: 'Drawer box thickness',
  help: 'How thick the boards of the drawer boxes are.',
  boards: ['drawer-box'], stock: 'drawer',
  saved: savedDrawerThicknessMm,
  unsaved: 'The carcass board\'s thickness, or the drawer material\'s stock.',
  fallback: (design, studioCtx) => drawerFallbackMm(studioCtx, design),
  assign: (design, drawerThicknessMm, _studioCtx, context?: ParameterAssignContext) => {
    if (!hasCarcass(design) || !validDrawerWallMillimetres(drawerThicknessMm)) return null;
    const drawerStockBacked = !!context?.materials || hasStockBackedRole(design, 'drawer');
    const candidate = structuredClone(design);
    if (context?.materials) {
      const materials = { ...resolveMaterials(candidate) };
      const currentId = materials.drawerDecorId ?? materials.carcassDecorId;
      const stock = resolveBoardStock(context.materials, currentId, drawerThicknessMm, 'drawers');
      if (stock.ok === false) {
        context.onReject?.(stock.reason, stock.message);
        return null;
      }
      materials.drawerDecorId = stock.value.id;
      candidate.materials = materials;
    }
    const now = constructionOf(design);
    const nextStockBacked = drawerStockBacked ? withStockBackedRole(now.stockBacked, 'drawer') : now.stockBacked;
    candidate.construction = constructionOf({
      construction: {
        ...now,
        drawerThicknessMm,
        ...(nextStockBacked ? { stockBacked: nextStockBacked } : {}),
      },
    });
    return candidate;
  },
  appliesTo: hasCarcass,
});

export const BOARD_PARAMETERS = [CARCASS_THICKNESS, SHELF_THICKNESS, DRAWER_THICKNESS] as const;
