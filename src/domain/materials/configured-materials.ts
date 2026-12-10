import { WORKTOP } from '../kitchen/kitchen-units';
import { findDecor, getDecor, knownDecors, type BoardDecorSKU, type TargetZone } from './decor-catalog';
import { withBacking } from '../make/backing-stock';

import { DEFAULT_HANDLE, HANDLE_FINISHES, findHandleKind, handleSizeFits, type HandleFinish, type HandleSize } from '../wardrobe/handles';
// Handle finishes, kinds and sizes are the handle registry's (domain/wardrobe/handles.ts).
export { HANDLE_FINISHES, type HandleFinish };
/** The metals of the interior fittings (rails, brackets), and the colour their swatch and the 3D view give each. */
export const ACCESSORY_FINISH_CATALOG = [
  { key: 'matte_black', name: 'Black', colour: '#242426' },
  { key: 'brushed_steel', name: 'Steel', colour: '#b9bdc2' },
  { key: 'anodized_champagne', name: 'Champagne', colour: '#c2b69c' },
] as const;
export type AccessoryFinish = typeof ACCESSORY_FINISH_CATALOG[number]['key'];
export const ACCESSORY_FINISHES = ACCESSORY_FINISH_CATALOG.map(f => f.key) as unknown as readonly [AccessoryFinish, ...AccessoryFinish[]];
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
export function assertDecorZone(id: string, zone: TargetZone) {
  if (!getDecor(id).allowedZones.includes(zone)) throw new Error(`Board decor ${id} is not allowed for ${zone}`);
}
type BoardFinishDesign = {
  product?: string | undefined; fin?: LegacyFinish | undefined;
  doors?: 'none' | 'hinged' | 'glass' | undefined; materials?: ConfiguredMaterialsState | undefined;
};
const boardZones = Object.keys(materialZoneFields) as TargetZone[];
const kitchenOnlyZone = (zone: TargetZone) => zone === 'worktop' || zone === 'backsplash';

/** The board zones a piece has (a worktop and backsplash only for kitchens). */
export const boardFinishZones = (design: BoardFinishDesign): readonly TargetZone[] =>
  boardZones.filter(zone => design.product === 'kitchen' || !kitchenOnlyZone(zone));

/** Each board zone a piece has, with the decors of `items` it takes: `items` is the caller's (B78). */
export const boardFinishGroups = (design: BoardFinishDesign, items: readonly BoardDecorSKU[]) =>
  boardFinishZones(design).map(id => ({ id, choices: items.filter(decor => decor.allowedZones.includes(id)) }));

/** The same board finish edit used by the materials panel and by room-piece commands. */
export function withBoardFinish<D extends BoardFinishDesign>(design: D, group: string, id: string, resolved?: BoardDecorSKU): D | null {
  const zone = boardZones.find(z => z === group && (design.product === 'kitchen' || !kitchenOnlyZone(z)));
  const decor = zone ? (resolved && resolved.id === id ? resolved : findDecor(id)) : undefined;
  if (!zone || !decor || !decor.allowedZones.includes(zone)) return null;
  const current = resolveMaterials({ materials: design.materials, fin: design.fin ?? 'Oak' });
  // The backing saves its drawer bottom stock with it (B72), from the installed known items: this edit has no offer.
  const materials = zone === 'backing' ? withBacking(current, decor, knownDecors()) : { ...current };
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
export function withOwnBoardFinish<D extends BoardFinishDesign>(design: D, zone: TargetZone, id: string, resolved?: BoardDecorSKU): D | null {
  const materials = { ...resolveMaterials(design), linkedDecors: false };
  return withBoardFinish({ ...design, materials }, zone, id, resolved);
}

export function withHandleFinish<D extends BoardFinishDesign>(design: D, finish: string): D | null {
  const key = HANDLE_FINISHES.find(key => key === finish);
  return key ? { ...design, materials: { ...resolveMaterials(design), handleFinish: key } } : null;
}

export function withAccessoryFinish<D extends BoardFinishDesign>(design: D, finish: string): D | null {
  const key = ACCESSORY_FINISHES.find(key => key === finish);
  return key ? { ...design, materials: { ...resolveMaterials(design), internalAccessoryFinish: key } } : null;
}

/** The handle's size falls back to 128 mm where offered, else the kind's first size. */
export function withHandle<D extends BoardFinishDesign>(design: D, id: string, size?: HandleSize): D | null {
  const def = findHandleKind(id);
  if (!def) return null;
  const sizes = def.sizes as readonly HandleSize[];
  const next = handleSizeFits(def, size) ? size : sizes.includes(DEFAULT_HANDLE.size) ? DEFAULT_HANDLE.size : sizes[0];
  const { handleKind: _kind, handleSize: _size, ...rest } = resolveMaterials(design);
  const plain = def.key === DEFAULT_HANDLE.kind && next === DEFAULT_HANDLE.size;
  return { ...design, materials: { ...rest, ...(plain ? {} : { handleKind: def.key, ...(next === undefined ? {} : { handleSize: next }) }) } };
}

export const hardwareDescription = (finish: HandleFinish) => finish === 'handleless_tip_on'
  ? 'Flush handleless push-to-open fronts with clean 2mm shadow gaps (zero visible handles)'
  : `${finish.replaceAll('_', ' ')} pulls; preserve configured positions and orientation`;
export const accessoryDescription = (finish: AccessoryFinish) => finish.replaceAll('_', ' ');

/** Unselected legacy worktops keep their original 40mm geometry. */
export const worktopThickness = (design: { materials?: ConfiguredMaterialsState | undefined; worktopThickness?: number | undefined }) =>
  design.worktopThickness ?? (design.materials?.worktopDecorId ? getDecor(design.materials.worktopDecorId).thicknessMm / 10 : WORKTOP.thickness);
