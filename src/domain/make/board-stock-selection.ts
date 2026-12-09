import { isKitchen } from '../furniture/furniture-module';
import type { ParameterAssignRejectReason } from '../construction/parameter-types';
import { rangeForParameter } from '../construction/parameter-limits';
import { resolveMaterials, type ConfiguredMaterialsState } from '../materials/configured-materials';
import type { BoardDecorSKU, TargetZone } from '../materials/decor-types';
import { stocksOf } from '../materials/material-stocks';
import type { EditorDesign } from '../wardrobe/editor-design';
import {
  carcassThicknessMm, drawerThicknessMm, hasCarcass, isStockBacked, savedCarcassThicknessMm,
  savedDrawerThicknessMm, savedShelfThicknessMm, shelfThicknessMm,
} from './board-values';
import { BOARD_MM } from './board-stock';

export type BoardStockResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: ParameterAssignRejectReason; readonly message: string };

/**
 * Resolve one board stock of the same material family (`manufacturer`, `code`, `surfaceStructure`) as `currentId`
 * in `zone` at exact finished `thicknessMm`, using only the studio's offered material items.
 */
export function resolveBoardStock(
  offered: readonly BoardDecorSKU[],
  currentId: string,
  thicknessMm: number,
  zone: TargetZone,
): BoardStockResult<BoardDecorSKU> {
  const current = offered.find(item => item.id === currentId);
  if (!current) {
    return { ok: false, reason: 'missing-stock', message: `Material ${currentId} is not offered for ${zone}` };
  }
  const match = stocksOf(offered, currentId, zone).find(item => item.thicknessMm === thicknessMm);
  if (!match) {
    return {
      ok: false, reason: 'missing-stock',
      message: `${current.name} is not offered in ${thicknessMm} mm for ${zone}`,
    };
  }
  return { ok: true, value: match };
}

/**
 * Apply a new material choice in `zone` to a piece using the same stock-family and hardware-limit rules as
 * thickness assignment. When a carcass change also affects saved shelf or drawer thicknesses, every affected
 * board role is validated together before anything changes.
 */
export function applyBoardMaterial<D extends EditorDesign>(
  design: D,
  zone: TargetZone,
  decorId: string,
  offered: readonly BoardDecorSKU[],
): BoardStockResult<D> {
  if ((zone === 'worktop' || zone === 'backsplash') && !isKitchen(design)) {
    return { ok: false, reason: 'does-not-fit', message: `${zone} is only available on kitchen cabinets` };
  }
  const chosen = offered.find(item => item.id === decorId);
  if (!chosen || !chosen.allowedZones.includes(zone)) {
    return { ok: false, reason: 'missing-stock', message: `Material ${decorId} is not offered for ${zone}` };
  }
  const materials: ConfiguredMaterialsState = { ...resolveMaterials(design) };

  if (zone === 'carcass' && hasCarcass(design)) {
    const targetCarcassMm = savedCarcassThicknessMm(design) ?? (isStockBacked(design) ? carcassThicknessMm(design) : chosen.thicknessMm);
    const carcassStock = resolveBoardStock(offered, decorId, targetCarcassMm, 'carcass');
    if (carcassStock.ok === false) return carcassStock;
    const carcassRange = rangeForParameter({ boards: ['side', 'partition', 'top', 'base'], platform: BOARD_MM, unit: 'mm' }, design);
    if (carcassStock.value.thicknessMm < carcassRange.min || carcassStock.value.thicknessMm > carcassRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `carcassThickness ${carcassStock.value.thicknessMm} mm is outside ${carcassRange.min}–${carcassRange.max} mm`,
      };
    }

    const savedShelfMm = savedShelfThicknessMm(design);
    let nextShelfId: string | undefined;
    if (savedShelfMm !== undefined && savedShelfMm !== carcassStock.value.thicknessMm) {
      const shelfStock = resolveBoardStock(offered, decorId, savedShelfMm, 'carcass');
      if (shelfStock.ok === false) return shelfStock;
      const shelfRange = rangeForParameter({ boards: ['shelf'], platform: BOARD_MM, unit: 'mm' }, design);
      if (shelfStock.value.thicknessMm < shelfRange.min || shelfStock.value.thicknessMm > shelfRange.max) {
        return {
          ok: false, reason: 'outside-range',
          message: `shelfThickness ${shelfStock.value.thicknessMm} mm is outside ${shelfRange.min}–${shelfRange.max} mm`,
        };
      }
      nextShelfId = shelfStock.value.id;
    }

    const savedDrawerMm = savedDrawerThicknessMm(design);
    let nextDrawerId = materials.drawerDecorId;
    if (savedDrawerMm !== undefined && !materials.drawerDecorId) {
      const drawerStock = resolveBoardStock(offered, decorId, savedDrawerMm, 'drawers');
      if (drawerStock.ok === false) return drawerStock;
      const drawerRange = rangeForParameter({ boards: ['drawer-box'], platform: BOARD_MM, unit: 'mm' }, design);
      if (drawerStock.value.thicknessMm < drawerRange.min || drawerStock.value.thicknessMm > drawerRange.max) {
        return {
          ok: false, reason: 'outside-range',
          message: `drawerThickness ${drawerStock.value.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
        };
      }
      if (drawerStock.value.id !== carcassStock.value.id) nextDrawerId = drawerStock.value.id;
    }

    const linked = !!materials.linkedDecors;
    const compatibleFront = chosen.allowedZones.includes('fronts');
    materials.carcassDecorId = carcassStock.value.id;
    if (nextShelfId) materials.shelfDecorId = nextShelfId;
    else delete materials.shelfDecorId;
    if (nextDrawerId) materials.drawerDecorId = nextDrawerId;
    if (linked) {
      if (compatibleFront && carcassStock.value.allowedZones.includes('fronts') && carcassStock.value.id === chosen.id) {
        materials.frontDecorId = carcassStock.value.id;
      } else {
        materials.linkedDecors = false;
      }
    }
    return { ok: true, value: { ...design, materials } };
  }

  if (zone === 'drawers' && hasCarcass(design)) {
    const targetDrawerMm = savedDrawerThicknessMm(design) ?? (isStockBacked(design) ? drawerThicknessMm(design) : chosen.thicknessMm);
    const drawerStock = resolveBoardStock(offered, decorId, targetDrawerMm, 'drawers');
    if (drawerStock.ok === false) return drawerStock;
    const drawerRange = rangeForParameter({ boards: ['drawer-box'], platform: BOARD_MM, unit: 'mm' }, design);
    if (drawerStock.value.thicknessMm < drawerRange.min || drawerStock.value.thicknessMm > drawerRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `drawerThickness ${drawerStock.value.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
      };
    }
    materials.drawerDecorId = drawerStock.value.id;
    return { ok: true, value: { ...design, materials } };
  }

  // Other zones (fronts, worktop, backing, backsplash) keep their independent SKU selection.
  const next: D = { ...design, materials };
  if (zone === 'fronts') {
    const linked = !!materials.linkedDecors;
    if (linked && chosen.allowedZones.includes('carcass') && hasCarcass(design)) {
      const targetCarcassMm = savedCarcassThicknessMm(design) ?? (isStockBacked(design) ? carcassThicknessMm(design) : chosen.thicknessMm);
      const carcassStock = resolveBoardStock(offered, decorId, targetCarcassMm, 'carcass');
      if (carcassStock.ok === true && carcassStock.value.id === chosen.id) {
        materials.carcassDecorId = chosen.id;
        materials.frontDecorId = chosen.id;
      } else {
        materials.frontDecorId = chosen.id;
        materials.linkedDecors = false;
      }
    } else {
      materials.frontDecorId = chosen.id;
      if (linked && materials.carcassDecorId !== chosen.id) materials.linkedDecors = false;
    }
    const glass = chosen.category === 'glass_mirror';
    if (design.doors !== 'none') next.doors = glass ? 'glass' : 'hinged';
    if (glass) materials.frontProfile = 'slab';
  } else if (zone === 'worktop') materials.worktopDecorId = chosen.id;
  else if (zone === 'backing') materials.backingDecorId = chosen.id;
  else if (zone === 'backsplash') materials.backsplashDecorId = chosen.id;

  return { ok: true, value: next };
}

/** Resolved board thicknesses for one piece (mm): carcass, shelf, drawer. */
export const resolvedBoardThicknessMm = (design: EditorDesign) => ({
  carcass: carcassThicknessMm(design),
  shelf: shelfThicknessMm(design),
  drawer: drawerThicknessMm(design),
});
