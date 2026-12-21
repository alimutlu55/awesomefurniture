import { isKitchen } from '../furniture/furniture-module';
import type { ParameterAssignRejectReason } from '../construction/parameter-types';
import { rangeForParameter } from '../construction/parameter-limits';
import { resolveMaterials, type ConfiguredMaterialsState } from '../materials/configured-materials';
import type { BoardDecorSKU, TargetZone } from '../materials/decor-types';
import { stocksOf } from '../materials/material-stocks';
import type { EditorDesign } from '../wardrobe/editor-design';
import {
  carcassThicknessMm, drawerThicknessMm, hasCarcass, hasDrawers, hasLegacyWholePieceStock, hasStockBackedRole, savedCarcassThicknessMm, savedDrawerThicknessMm, savedShelfThicknessMm, shelfThicknessMm,
} from './board-values';
import { BOARD_MM, DEFAULT_BOARD_MM } from './board-stock';
import { BACK_CONSTRUCTION_MM, constructionOf, type Construction, withStockBackedRole } from './make-construction';
import { wardrobeBackThickness } from '../wardrobe/back-values';
import { keepFrontStock } from './front-stock';
import { withBacking } from './backing-stock';
import { ownStock, unsavedStock, updatePartDecors, type StockPart } from './part-stocks';

import type { StudioContext } from '../catalog/studio-context';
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
  if (current.allowedZones.includes(zone) && current.thicknessMm === thicknessMm) {
    return { ok: true, value: current };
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
  const drawerRange = rangeForParameter(studioCtx, { boards: ['drawer-box'], platform: BOARD_MM, unit: 'mm' }, design);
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
    const drawerRange = rangeForParameter(studioCtx, { boards: ['drawer-box'], platform: BOARD_MM, unit: 'mm' }, design);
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
