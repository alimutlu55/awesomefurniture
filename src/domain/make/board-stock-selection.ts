import { isKitchen } from '../furniture/furniture-module';
import type { ParameterAssignRejectReason } from '../construction/parameter-types';
import { rangeForParameter } from '../construction/parameter-limits';
import { resolveMaterials, type ConfiguredMaterialsState } from '../materials/configured-materials';
import type { BoardDecorSKU, TargetZone } from '../materials/decor-types';
import { stocksOf } from '../materials/material-stocks';
import type { EditorDesign } from '../wardrobe/editor-design';
import {
  carcassThicknessMm, drawerThicknessMm, hasCarcass, hasStockBackedRole, savedCarcassThicknessMm,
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

interface CarcassFamilyResolution {
  readonly carcass: BoardDecorSKU;
  readonly shelfDecorId: string | undefined;
  readonly drawerDecorId: string | undefined;
  readonly partDecorByMm: ReadonlyMap<number, string>;
}

/**
 * Resolve and validate every board role that belongs to the carcass material family (carcass, independent shelf,
 * and carcass-inherited drawer box) together before any field is mutated.
 */
function resolveCarcassFamilyUpdate(
  design: EditorDesign,
  decorId: string,
  chosen: BoardDecorSKU,
  materials: ConfiguredMaterialsState,
  offered: readonly BoardDecorSKU[],
): BoardStockResult<CarcassFamilyResolution> {
  const carcassStockBacked = hasStockBackedRole(design, 'carcass');
  const shelfStockBacked = hasStockBackedRole(design, 'shelf');
  const drawerStockBacked = hasStockBackedRole(design, 'drawer');

  let carcass = chosen;
  if (carcassStockBacked) {
    const targetCarcassMm = savedCarcassThicknessMm(design) ?? carcassThicknessMm(design);
    const carcassStock = resolveBoardStock(offered, decorId, targetCarcassMm, 'carcass');
    if (carcassStock.ok === false) return carcassStock;
    const carcassRange = rangeForParameter({ boards: ['side', 'partition', 'top', 'base'], platform: BOARD_MM, unit: 'mm' }, design);
    if (carcassStock.value.thicknessMm < carcassRange.min || carcassStock.value.thicknessMm > carcassRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `carcassThickness ${carcassStock.value.thicknessMm} mm is outside ${carcassRange.min}–${carcassRange.max} mm`,
      };
    }
    carcass = carcassStock.value;
  }

  const savedShelfMm = savedShelfThicknessMm(design);
  const needsShelfStock = (shelfStockBacked || !!materials.shelfDecorId)
    && (savedShelfMm !== undefined || !!materials.shelfDecorId);
  const targetShelfMm = savedShelfMm ?? (materials.shelfDecorId ? shelfThicknessMm(design) : undefined);
  let shelfDecorId: string | undefined;
  if (needsShelfStock && targetShelfMm !== undefined && targetShelfMm !== carcass.thicknessMm) {
    const shelfStock = resolveBoardStock(offered, decorId, targetShelfMm, 'carcass');
    if (shelfStock.ok === false) return shelfStock;
    const shelfRange = rangeForParameter({ boards: ['shelf'], platform: BOARD_MM, unit: 'mm' }, design);
    if (shelfStock.value.thicknessMm < shelfRange.min || shelfStock.value.thicknessMm > shelfRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `shelfThickness ${shelfStock.value.thicknessMm} mm is outside ${shelfRange.min}–${shelfRange.max} mm`,
      };
    }
    if (shelfStock.value.id !== carcass.id) shelfDecorId = shelfStock.value.id;
  }

  const savedDrawerMm = savedDrawerThicknessMm(design);
  let drawerDecorId = materials.drawerDecorId;
  if (drawerStockBacked && savedDrawerMm !== undefined && !materials.drawerDecorId) {
    const drawerStock = resolveBoardStock(offered, decorId, savedDrawerMm, 'drawers');
    if (drawerStock.ok === false) return drawerStock;
    const drawerRange = rangeForParameter({ boards: ['drawer-box'], platform: BOARD_MM, unit: 'mm' }, design);
    if (drawerStock.value.thicknessMm < drawerRange.min || drawerStock.value.thicknessMm > drawerRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `drawerThickness ${drawerStock.value.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
      };
    }
    if (drawerStock.value.id !== carcass.id) drawerDecorId = drawerStock.value.id;
  }

  const partDecorByMm = new Map<number, string>();
  if (carcassStockBacked || shelfStockBacked) {
    for (const part of [...design.dividers, ...design.secs.flat()]) {
      if (part.thicknessMm === undefined && !part.decorId) continue;
      const targetMm = part.thicknessMm ?? carcass.thicknessMm;
      const partStock = resolveBoardStock(offered, decorId, targetMm, 'carcass');
      if (partStock.ok === false) return partStock;
      partDecorByMm.set(targetMm, partStock.value.id);
    }
  }

  return { ok: true, value: { carcass, shelfDecorId, drawerDecorId, partDecorByMm } };
}

function updatePartDecors<D extends EditorDesign>(design: D, carcass: BoardDecorSKU, partDecorByMm: ReadonlyMap<number, string>): D {
  if (!partDecorByMm.size) return design;
  const remap = <T extends { thicknessMm?: number | undefined; decorId?: string | undefined }>(part: T): T => {
    if (!part.decorId && part.thicknessMm === undefined) return part;
    const targetMm = part.thicknessMm ?? carcass.thicknessMm;
    const nextId = partDecorByMm.get(targetMm);
    return nextId ? { ...part, decorId: nextId } : part;
  };
  return {
    ...design,
    dividers: design.dividers.map(remap),
    secs: design.secs.map(sec => sec.map(remap)),
  };
}

/**
 * Apply a new material choice in `zone` to a piece using the same stock-family and hardware-limit rules as
 * thickness assignment. Any change that affects the carcass family (carcass edits or linked front edits)
 * resolves and validates carcass, shelf and drawer stocks together before anything changes.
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
    const resolved = resolveCarcassFamilyUpdate(design, decorId, chosen, materials, offered);
    if (resolved.ok === false) return resolved;
    const { carcass, shelfDecorId, drawerDecorId, partDecorByMm } = resolved.value;
    const linked = !!materials.linkedDecors;
    materials.carcassDecorId = carcass.id;
    if (shelfDecorId) materials.shelfDecorId = shelfDecorId;
    else delete materials.shelfDecorId;
    if (drawerDecorId) materials.drawerDecorId = drawerDecorId;
    if (linked) {
      if (chosen.allowedZones.includes('fronts') && carcass.allowedZones.includes('fronts') && carcass.id === chosen.id) {
        materials.frontDecorId = carcass.id;
      } else {
        materials.linkedDecors = false;
      }
    }
    return { ok: true, value: updatePartDecors({ ...design, materials }, carcass, partDecorByMm) };
  }

  if (zone === 'drawers' && hasCarcass(design)) {
    if (hasStockBackedRole(design, 'drawer')) {
      const targetDrawerMm = savedDrawerThicknessMm(design) ?? drawerThicknessMm(design);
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
    } else {
      if (hasStockBackedRole(design, 'carcass')) {
        const drawerRange = rangeForParameter({ boards: ['drawer-box'], platform: BOARD_MM, unit: 'mm' }, design);
        if (chosen.thicknessMm < drawerRange.min || chosen.thicknessMm > drawerRange.max) {
          return {
            ok: false, reason: 'outside-range',
            message: `drawerThickness ${chosen.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
          };
        }
      }
      materials.drawerDecorId = chosen.id;
    }
    return { ok: true, value: { ...design, materials } };
  }

  // Other zones (fronts, worktop, backing, backsplash).
  const next: D = { ...design, materials };
  if (zone === 'fronts') {
    const linked = !!materials.linkedDecors;
    if (linked && chosen.allowedZones.includes('carcass') && hasCarcass(design)) {
      const resolved = resolveCarcassFamilyUpdate(design, decorId, chosen, materials, offered);
      if (resolved.ok === false) return resolved;
      const { carcass, shelfDecorId, drawerDecorId, partDecorByMm } = resolved.value;
      materials.carcassDecorId = carcass.id;
      if (shelfDecorId) materials.shelfDecorId = shelfDecorId;
      else delete materials.shelfDecorId;
      if (drawerDecorId) materials.drawerDecorId = drawerDecorId;
      materials.frontDecorId = chosen.id;
      if (carcass.id !== chosen.id) materials.linkedDecors = false;
      const updated = updatePartDecors(next, carcass, partDecorByMm);
      const glass = chosen.category === 'glass_mirror';
      if (design.doors !== 'none') updated.doors = glass ? 'glass' : 'hinged';
      if (glass) materials.frontProfile = 'slab';
      return { ok: true, value: updated };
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
