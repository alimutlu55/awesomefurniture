import { isSingleBoardUnit, isWorktopFixture, kitchenUnit, singleBoardStock, WORKTOP } from '../../../design/domain/kitchen/kitchen-units';
import { findDecor, getDecor, knownDecors, type BoardDecorSKU, type TargetZone } from './decor-catalog';
import { withBacking } from '../make/backing-stock';

import type { MetalFinishDef } from '../hardware/handles-hardware';
import { DEFAULT_HANDLE, PUSH_TO_OPEN, findHandleFinish, findHandleKind, finishWords, handleSizeFits, type HandleFinish, type HandleSize } from '../wardrobe/handles';
import type { StudioContext } from '../studio-context';
// Handle finishes, kinds and sizes are the handle registry's (catalogue/domain/wardrobe/handles.ts).
export type { HandleFinish };
/**
 * The platform's metals of the interior fittings (rails, brackets), and how their swatch and the 3D view draw each. All
 * three are satin: the 3D view has always drawn the fittings inside at one sheen.
 */
export const ACCESSORY_FINISH_CATALOG: readonly MetalFinishDef[] = [
  { key: 'matte_black', name: 'Black', colour: '#242426', sheen: 'satin' },
  { key: 'brushed_steel', name: 'Steel', colour: '#b9bdc2', sheen: 'satin' },
  { key: 'anodized_champagne', name: 'Champagne', colour: '#c2b69c', sheen: 'satin' },
];
/** An accessory finish's id: a platform key or a business's own (`b:<business>:<id>`, B82). */
export type AccessoryFinish = string;
/** An accessory finish by its id: `known`'s when given (a server request's catalog, B90), else the installed catalog's
 * (own finishes too); undefined when unknown. */
export const findAccessoryFinish = (studioCtx: StudioContext, key: string | undefined): MetalFinishDef | undefined =>
  key === undefined ? undefined : studioCtx.get('accessory-finishes', key)?.item;
/** An accessory finish to draw: an id the catalog does not know draws as the platform's first finish. */
export const accessoryFinishDef = (studioCtx: StudioContext, key: string | undefined): MetalFinishDef =>
  findAccessoryFinish(studioCtx, key) ?? ACCESSORY_FINISH_CATALOG[0]!;
export interface ConfiguredMaterialsState {
  carcassDecorId: string;
  frontDecorId: string;
  handleFinish: HandleFinish;
  /** The handle's kind and size (handles.ts); absent: a 128 mm bar, as every design saved before handles had a kind. */
  handleKind?: string | undefined;
  handleSize?: HandleSize | undefined;
  internalAccessoryFinish: AccessoryFinish;
  worktopDecorId?: string | undefined;
  backingDecorId?: string | undefined;
  /** The drawers' bottom stock: the backing family's 6 mm stock (the backing itself where the family has none), saved with
   * the backing (`withBacking`, B72). Absent on designs saved before, which keep the read-time pick (`legacyDrawerBottomStock`). */
  drawerBottomDecorId?: string | undefined;
  drawerDecorId?: string | undefined;
  shelfDecorId?: string | undefined;
  backsplashDecorId?: string | undefined;
  frontProfile?: 'slab' | 'micro_shaker' | undefined;
  integratedLed?: boolean | undefined;
  linkedDecors?: boolean | undefined;
}

export const materialZoneFields = {
  carcass: 'carcassDecorId', fronts: 'frontDecorId', worktop: 'worktopDecorId', backing: 'backingDecorId',
  drawers: 'drawerDecorId', backsplash: 'backsplashDecorId',
} as const;

const legacyDecors = { Oak: 'egger-h1318-st10', White: 'egger-w1100-st9', Walnut: 'egger-h3734-st9',
  Graphite: 'egger-u963-st9', Sage: 'egger-u638-st9' } as const;
export type LegacyFinish = keyof typeof legacyDecors;
export function defaultMaterials(finish: LegacyFinish = 'Oak'): ConfiguredMaterialsState {
  return { carcassDecorId: legacyDecors[finish], frontDecorId: legacyDecors[finish], handleFinish: 'brushed_brass',
    internalAccessoryFinish: 'anodized_champagne', linkedDecors: true };
}
/** Missing materials is the version-1 legacy format. Once selected, IDs exclusively own the appearance. */
export function resolveMaterials(design: { materials?: ConfiguredMaterialsState | undefined; fin?: LegacyFinish | undefined; finish?: LegacyFinish | undefined }): ConfiguredMaterialsState {
  return design.materials ?? defaultMaterials(design.fin ?? design.finish ?? 'Oak');
}
export function assertDecorZone(studioCtx: StudioContext, id: string, zone: TargetZone) {
  if (!getDecor(studioCtx, id).allowedZones.includes(zone)) throw new Error(`Board decor ${id} is not allowed for ${zone}`);
}
type BoardFinishDesign = {
  product?: string | undefined; unit?: string | undefined; fin?: LegacyFinish | undefined;
  doors?: 'none' | 'hinged' | 'glass' | undefined; materials?: ConfiguredMaterialsState | undefined;
};
const boardZones = Object.keys(materialZoneFields) as TargetZone[];
/** What of a piece each zone is. */
export const FINISH_ZONE_MEANS: Readonly<Record<TargetZone, string>> = {
  carcass: 'The box: its sides, top, base, partitions and shelves.', fronts: 'Its doors and the drawer fronts on show.', backing: 'The thin board that closes its back.',
  drawers: 'The drawer boxes, behind their fronts.', worktop: 'The worktop on it.', backsplash: 'The upstand behind the worktop, on the wall.',
};
const kitchenOnlyZone = (zone: TargetZone) => zone === 'worktop' || zone === 'backsplash';

/** Whether a decor can be used on `zone` of `design`: standalone solid boards (fillers, end panels, wall shelves)
 * take solid sheet finishes, never glass or mirror door glazing. */
export const decorAllowedOnPiece = (design: BoardFinishDesign, zone: TargetZone, decor: Pick<BoardDecorSKU, 'allowedZones' | 'category'>): boolean =>
  decor.allowedZones.includes(zone) && !(isSingleBoardUnit(design) && decor.category === 'glass_mirror');

/** The board zones a piece physically has: appliances have none; single-board pieces have their own board stock
 * (plus worktop/backsplash only when standing under a worktop); cabinets have all zones of their kind. */
export const boardFinishZones = (design: BoardFinishDesign): readonly TargetZone[] => {
  if (design.product === 'kitchen') {
    if (isWorktopFixture(design)) return [];
    const stock = singleBoardStock(design);
    if (stock) {
      const primary: TargetZone = stock === 'front' ? 'fronts' : 'carcass';
      return kitchenUnit(design.unit).worktop ? [primary, 'worktop', 'backsplash'] : [primary];
    }
  }
  return boardZones.filter(zone => design.product === 'kitchen' || !kitchenOnlyZone(zone));
};

/** Each board zone a piece has, with the decors of `items` it takes: `items` is the caller's (B78). */
export const boardFinishGroups = (design: BoardFinishDesign, items: readonly BoardDecorSKU[]) =>
  boardFinishZones(design).map(id => ({ id, choices: items.filter(decor => decorAllowedOnPiece(design, id, decor)) }));

/** The same board finish edit used by the materials panel and by room-piece commands. */
export function withBoardFinish<D extends BoardFinishDesign>(studioCtx: StudioContext, design: D, group: string, id: string, resolved?: BoardDecorSKU): D | null {
  const zone = boardFinishZones(design).find(z => z === group);
  const decor = zone ? (resolved && resolved.id === id ? resolved : findDecor(studioCtx, id)) : undefined;
  return zone && decor ? setBoardFinish(studioCtx, design, zone, decor) : null;
}

function setBoardFinish<D extends BoardFinishDesign>(studioCtx: StudioContext, design: D, zone: TargetZone, decor: BoardDecorSKU): D | null {
  if (!decorAllowedOnPiece(design, zone, decor)) return null;
  const id = decor.id, current = resolveMaterials({ materials: design.materials, fin: design.fin ?? 'Oak' });
  // The backing saves its drawer bottom stock with it (B72), from the installed known items: this edit has no offer.
  const materials = zone === 'backing' ? withBacking(current, decor, knownDecors(studioCtx)) : { ...current };
  const linked = (zone === 'carcass' || zone === 'fronts') && materials.linkedDecors;
  const compatible = decor.allowedZones.includes('carcass') && decor.allowedZones.includes('fronts');
  if (linked && compatible) materials.carcassDecorId = materials.frontDecorId = id;
  else if (zone !== 'backing') { materials[materialZoneFields[zone]] = id; if (linked) materials.linkedDecors = false; }
  const next = { ...design, materials };
  if (zone === 'fronts') {
    const glass = decor.category === 'glass_mirror';
    // The doors a piece has take the new decor; a piece without doors gets none from a finish.
    if (design.doors !== 'none') next.doors = glass ? 'glass' : 'hinged';
    if (glass) materials.frontProfile = 'slab';
  }
  return next;
}

/** Paint one zone independently of the linked carcass and fronts. */
export function withOwnBoardFinish<D extends BoardFinishDesign>(studioCtx: StudioContext, design: D, zone: TargetZone, id: string, resolved?: BoardDecorSKU): D | null {
  const materials = { ...resolveMaterials(design), linkedDecors: false };
  return withBoardFinish(studioCtx, { ...design, materials }, zone, id, resolved);
}

/** A business's default for one zone of a kind, saved on every new piece of it, a single board or an appliance too:
 * what its kitchen is made of, also in the zones this piece has no board for, so no decor it never chose stays behind. */
export function withDefaultBoardFinish<D extends BoardFinishDesign>(studioCtx: StudioContext, design: D, zone: TargetZone, id: string, resolved?: BoardDecorSKU): D | null {
  const decor = resolved?.id === id ? resolved : findDecor(studioCtx, id);
  if (!decor || !boardFinishZones({ product: design.product }).includes(zone)) return null;
  return setBoardFinish(studioCtx, { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } }, zone, decor);
}

/** A known handle finish (the installed catalog's, own ones too); null for an id no catalog knows. */
export function withHandleFinish<D extends BoardFinishDesign>(studioCtx: StudioContext, design: D, finish: string): D | null {
  return findHandleFinish(studioCtx, finish) ? { ...design, materials: { ...resolveMaterials(design), handleFinish: finish } } : null;
}

/** A known accessory finish (the installed catalog's, own ones too); null for an id no catalog knows. */
export function withAccessoryFinish<D extends BoardFinishDesign>(studioCtx: StudioContext, design: D, finish: string): D | null {
  return findAccessoryFinish(studioCtx, finish) ? { ...design, materials: { ...resolveMaterials(design), internalAccessoryFinish: finish } } : null;
}

/** The handle's size falls back to 128 mm where offered, else the kind's first size. */
export function withHandle<D extends BoardFinishDesign>(studioCtx: StudioContext, design: D, id: string, size?: HandleSize): D | null {
  const def = findHandleKind(studioCtx, id);
  if (!def) return null;
  const sizes = def.sizes as readonly HandleSize[];
  const next = handleSizeFits(studioCtx, def, size) ? size : sizes.includes(DEFAULT_HANDLE.size) ? DEFAULT_HANDLE.size : sizes[0];
  const { handleKind: _kind, handleSize: _size, ...rest } = resolveMaterials(design);
  const plain = def.key === DEFAULT_HANDLE.kind && next === DEFAULT_HANDLE.size;
  return { ...design, materials: { ...rest, ...(plain ? {} : { handleKind: def.key, ...(next === undefined ? {} : { handleSize: next }) }) } };
}

export const hardwareDescription = (studioCtx: StudioContext, finish: HandleFinish) => finish === PUSH_TO_OPEN
  ? 'Flush handleless push-to-open fronts with clean 2mm shadow gaps (zero visible handles)'
  : `${finishWords(findHandleFinish(studioCtx, finish) ?? { name: finish })} pulls; preserve configured positions and orientation`;
/**
 * The fittings' metal in a line of text. A platform finish keeps the words its key has always given ("brushed steel":
 * its name, "Steel", is the swatch's short label); an own finish is named by its name and code.
 */
export const accessoryDescription = (studioCtx: StudioContext, finish: AccessoryFinish) => {
  if (ACCESSORY_FINISH_CATALOG.some(f => f.key === finish)) return finish.replaceAll('_', ' ');
  return finishWords(findAccessoryFinish(studioCtx, finish) ?? { name: finish });
};

/** Unselected legacy worktops keep their original 40mm geometry. */
export const worktopThickness = (studioCtx: StudioContext, design: { materials?: ConfiguredMaterialsState | undefined; worktopThickness?: number | undefined }) =>
  design.worktopThickness ?? (design.materials?.worktopDecorId ? getDecor(studioCtx, design.materials.worktopDecorId).thicknessMm / 10 : WORKTOP.thickness);
