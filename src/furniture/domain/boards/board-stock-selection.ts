import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import type { ConfiguredMaterialsState, TargetZone } from '../../../design/domain/wardrobe/material-choices';
import { isKitchen } from '../../../design/domain/furniture/furniture-traits';
import { rangeForParameter } from '../construction/parameter-limits';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { BoardDecorSKU } from '../../../catalogue/domain/materials/decor-types';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import {
  carcassThicknessMm, drawerThicknessMm, hasCarcass, hasLegacyWholePieceStock, hasStockBackedRole, savedCarcassThicknessMm, savedDrawerThicknessMm, savedShelfThicknessMm, shelfThicknessMm,
} from '../../../catalogue/domain/make/board-values';
import { BOARD_MM, DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import { BACK_CONSTRUCTION_MM, type Construction, withStockBackedRole } from '../../../design/domain/make/make-construction';
import { wardrobeBackThickness } from '../wardrobe/back-values';
import { drawerWallRange, resolveInheritedDrawerStock } from '../make/drawer-stock';
import { keepFrontStock } from './front-stock';
import { withBacking } from '../../../catalogue/domain/make/backing-stock';
import { ownStock, unsavedStock, updatePartDecors, type StockPart } from './part-stocks';
import { resolveBoardStock, type BoardStockResult } from '../make/stock-match';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The range a piece's back may take: the back's platform range narrowed by the hardware fixing it (a nailed back's nail).
 * Read through `parameterRange(design, 'backThickness')` where the registry is in reach; this is the same rule. */
export const backThicknessRange = (studioCtx: StudioContext, design: EditorDesign) =>
  rangeForParameter(studioCtx, { boards: ['back'], platform: BACK_CONSTRUCTION_MM.backThicknessMm, unit: 'mm' }, design);

/** A piece's back cut from `sku`: the backing material (with its drawer bottom stock among `items`, `withBacking`) and the
 * back's thickness saved together, as one stock-backed choice. The caller has checked the range. */
export function withBackStock<D extends EditorDesign>(design: D, sku: BoardDecorSKU, items: readonly BoardDecorSKU[]): D {
  const now = constructionOf(design);
  const construction: Construction = constructionOf({
    construction: { ...now, backThicknessMm: sku.thicknessMm, stockBacked: withStockBackedRole(now.stockBacked, 'back') },
  });
  return { ...design, materials: withBacking(resolveMaterials(design), sku, items), construction };
}

/** Choosing a backing finish keeps the back's thickness true: a backing of another thickness sets the back to it when its
 * range allows, else it is refused with the limit. An old whole-piece stock keeps its back, which follows the carcass. */
function chooseBacking<D extends EditorDesign>(studioCtx: StudioContext, design: D, chosen: BoardDecorSKU, offered: readonly BoardDecorSKU[]): BoardStockResult<D> {
  const same = !hasCarcass(design) || hasLegacyWholePieceStock(studioCtx, design)
    || chosen.thicknessMm === Math.round(wardrobeBackThickness(studioCtx, design) * 10);
  if (same) return { ok: true, value: { ...design, materials: withBacking(resolveMaterials(design), chosen, offered) } };
  const { min, max, limitedBy } = backThicknessRange(studioCtx, design);
  if (chosen.thicknessMm < min || chosen.thicknessMm > max) {
    const by = chosen.thicknessMm > max ? limitedBy?.max : limitedBy?.min;
    return {
      ok: false, reason: 'outside-range',
      message: `backThickness ${chosen.thicknessMm} mm is outside ${min}–${max} mm${by ? ` (${by})` : ''}`,
    };
  }
  return { ok: true, value: withBackStock(design, chosen, offered) };
}

interface CarcassFamilyResolution {
  readonly carcass: BoardDecorSKU;
  readonly shelfDecorId: string | undefined;
  readonly drawerDecorId: string | undefined;
  readonly addDrawerRole: boolean;
  readonly partDecorByMm: ReadonlyMap<number, string>;
}

/**
 * Resolve and validate every board role that belongs to the carcass material family (carcass, independent shelf,
 * and carcass-inherited drawer box) together before any field is mutated.
 */
function resolveCarcassFamilyUpdate(
  studioCtx: StudioContext,
  design: EditorDesign,
  decorId: string,
  chosen: BoardDecorSKU,
  materials: ConfiguredMaterialsState, offered: readonly BoardDecorSKU[],
): BoardStockResult<CarcassFamilyResolution> {
  const carcassStockBacked = hasStockBackedRole(design, 'carcass');
  const shelfStockBacked = hasStockBackedRole(design, 'shelf');

  let carcass = chosen;
  if (carcassStockBacked) {
    const targetCarcassMm = savedCarcassThicknessMm(design) ?? carcassThicknessMm(studioCtx, design);
    const carcassStock = resolveBoardStock(offered, decorId, targetCarcassMm, 'carcass');
    if (carcassStock.ok === false) return carcassStock;
    const carcassRange = rangeForParameter(studioCtx, { boards: ['side', 'partition', 'top', 'base'], platform: BOARD_MM, unit: 'mm' }, design);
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
  const targetShelfMm = savedShelfMm ?? (materials.shelfDecorId ? shelfThicknessMm(studioCtx, design) : undefined);
  let shelfDecorId: string | undefined;
  if (needsShelfStock && targetShelfMm !== undefined && targetShelfMm !== carcass.thicknessMm) {
    const shelfStock = resolveBoardStock(offered, decorId, targetShelfMm, 'carcass');
    if (shelfStock.ok === false) return shelfStock;
    const shelfRange = rangeForParameter(studioCtx, { boards: ['shelf'], platform: BOARD_MM, unit: 'mm' }, design);
    if (shelfStock.value.thicknessMm < shelfRange.min || shelfStock.value.thicknessMm > shelfRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `shelfThickness ${shelfStock.value.thicknessMm} mm is outside ${shelfRange.min}–${shelfRange.max} mm`,
      };
    }
    if (shelfStock.value.id !== carcass.id) shelfDecorId = shelfStock.value.id;
  }

  const inheritedDrawer = resolveInheritedDrawerStock(studioCtx, design, carcass, materials, offered);
  if (inheritedDrawer.ok === false) return inheritedDrawer;
  const { drawerDecorId, addDrawerRole } = inheritedDrawer.value;

  const parts = resolvePartStocks(design, part => (carcassStockBacked || shelfStockBacked) && ownStock(part), decorId, carcass.thicknessMm, offered);
  if (parts.ok === false) return parts;

  return { ok: true, value: { carcass, shelfDecorId, drawerDecorId, addDrawerRole, partDecorByMm: parts.value } };
}

/** The stock of the carcass family (`decorId`'s) at the thickness of each part `takes` (a part without one: `carcassMm`). */
function resolvePartStocks(
  design: EditorDesign, takes: (part: StockPart) => boolean, decorId: string, carcassMm: number, offered: readonly BoardDecorSKU[],
): BoardStockResult<ReadonlyMap<number, string>> {
  const byMm = new Map<number, string>();
  for (const part of [...design.dividers, ...design.secs.flat()].filter(takes)) {
    const targetMm = part.thicknessMm ?? carcassMm;
    const partStock = resolveBoardStock(offered, decorId, targetMm, 'carcass');
    if (partStock.ok === false) return partStock;
    byMm.set(targetMm, partStock.value.id);
  }
  return { ok: true, value: byMm };
}

/** B72: a part given its own thickness before its role was stock-backed saves the carcass family's stock at that thickness
 * among `offered`, as `setPanelThickness` does; a saved stock is kept. Refused when the family has none at that thickness. */
export function withPartStocks<D extends EditorDesign>(studioCtx: StudioContext, design: D, offered: readonly BoardDecorSKU[]): BoardStockResult<D> {
  const parts = resolvePartStocks(design, unsavedStock, resolveMaterials(design).carcassDecorId, carcassThicknessMm(studioCtx, design), offered);
  if (parts.ok === false) return parts;
  return { ok: true, value: updatePartDecors(design, carcassThicknessMm(studioCtx, design), parts.value, unsavedStock) };
}

/**
 * Apply a new material choice in `zone` to a piece using the same stock-family and hardware-limit rules as
 * thickness assignment. Any change that affects the carcass family (carcass edits or linked front edits)
 * resolves and validates carcass, shelf and drawer stocks together before anything changes.
 */
export function applyBoardMaterial<D extends EditorDesign>(
  studioCtx: StudioContext,
  design: D,
  zone: TargetZone,
  decorId: string, offered: readonly BoardDecorSKU[],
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
    const resolved = resolveCarcassFamilyUpdate(studioCtx, design, decorId, chosen, materials, offered);
    if (resolved.ok === false) return resolved;
    const { carcass, shelfDecorId, drawerDecorId, addDrawerRole, partDecorByMm } = resolved.value;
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
    const nextDesign = addDrawerRole
      ? {
        ...design,
        materials,
        construction: constructionOf({
          construction: { ...constructionOf(design), stockBacked: withStockBackedRole(constructionOf(design).stockBacked, 'drawer') },
        }),
      }
      : { ...design, materials };
    return { ok: true, value: updatePartDecors(nextDesign, carcass.thicknessMm, partDecorByMm) };
  }

  if (zone === 'drawers' && hasCarcass(design)) {
    const drawerRange = drawerWallRange(studioCtx, design);
    if (hasStockBackedRole(design, 'drawer') && savedDrawerThicknessMm(design) !== undefined) {
      const targetDrawerMm = savedDrawerThicknessMm(design)!;
      const drawerStock = resolveBoardStock(offered, decorId, targetDrawerMm, 'drawers');
      if (drawerStock.ok === false) return drawerStock;
      if (drawerStock.value.thicknessMm < drawerRange.min || drawerStock.value.thicknessMm > drawerRange.max) {
        return {
          ok: false, reason: 'outside-range',
          message: `drawerThickness ${drawerStock.value.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
        };
      }
      materials.drawerDecorId = drawerStock.value.id;
      return { ok: true, value: { ...design, materials } };
    }
    if (chosen.thicknessMm < drawerRange.min || chosen.thicknessMm > drawerRange.max) {
      return {
        ok: false, reason: 'outside-range',
        message: `drawerThickness ${chosen.thicknessMm} mm is outside ${drawerRange.min}–${drawerRange.max} mm`,
      };
    }
    materials.drawerDecorId = chosen.id;
    const now = constructionOf(design);
    const shouldMarkDrawer = hasStockBackedRole(design, 'drawer') || chosen.thicknessMm !== DEFAULT_BOARD_MM;
    const nextConstruction = shouldMarkDrawer
      ? constructionOf({ construction: { ...now, stockBacked: withStockBackedRole(now.stockBacked, 'drawer') } })
      : design.construction;
    return { ok: true, value: { ...design, materials, ...(nextConstruction ? { construction: nextConstruction } : {}) } };
  }

  if (zone === 'backing') return chooseBacking(studioCtx, { ...design, materials }, chosen, offered);

  // Other zones (fronts, worktop, backsplash).
  const next: D = { ...design, materials };
  if (zone === 'fronts') {
    const linked = !!materials.linkedDecors;
    if (linked && chosen.allowedZones.includes('carcass') && hasCarcass(design)) {
      const resolved = resolveCarcassFamilyUpdate(studioCtx, design, decorId, chosen, materials, offered);
      if (resolved.ok === false) return resolved;
      const { carcass, shelfDecorId, drawerDecorId, addDrawerRole, partDecorByMm } = resolved.value;
      materials.carcassDecorId = carcass.id;
      if (shelfDecorId) materials.shelfDecorId = shelfDecorId;
      else delete materials.shelfDecorId;
      if (drawerDecorId) materials.drawerDecorId = drawerDecorId;
      materials.frontDecorId = chosen.id;
      if (carcass.id !== chosen.id) materials.linkedDecors = false;
      const withDrawerRole = addDrawerRole
        ? {
          ...next,
          construction: constructionOf({
            construction: { ...constructionOf(design), stockBacked: withStockBackedRole(constructionOf(design).stockBacked, 'drawer') },
          }),
        }
        : next;
      const updated = updatePartDecors(withDrawerRole, carcass.thicknessMm, partDecorByMm);
      const glass = chosen.category === 'glass_mirror';
      if (design.doors !== 'none') updated.doors = glass ? 'glass' : 'hinged';
      if (glass) materials.frontProfile = 'slab';
      return keepFrontStock(studioCtx, design, updated, chosen);
    } else {
      materials.frontDecorId = chosen.id;
      if (linked && materials.carcassDecorId !== chosen.id) materials.linkedDecors = false;
    }
    const glass = chosen.category === 'glass_mirror';
    if (design.doors !== 'none') next.doors = glass ? 'glass' : 'hinged';
    if (glass) materials.frontProfile = 'slab';
    return keepFrontStock(studioCtx, design, next, chosen);
  } else if (zone === 'worktop') materials.worktopDecorId = chosen.id;
  else if (zone === 'backsplash') materials.backsplashDecorId = chosen.id;

  return { ok: true, value: next };
}

/** Resolved board thicknesses for one piece (mm): carcass, shelf, drawer. */
export const resolvedBoardThicknessMm = (studioCtx: StudioContext, design: EditorDesign) => ({
  carcass: carcassThicknessMm(studioCtx, design),
  shelf: shelfThicknessMm(studioCtx, design),
  drawer: drawerThicknessMm(studioCtx, design),
});
