import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import type { ItemKind } from '../wardrobe/wardrobe';
import { createInitialDesign } from '../wardrobe/default-design';
import { defaultMaterials } from '../materials/configured-materials';
import { fitting, hasTrait, startingPurpose } from '../wardrobe/fittings';
import { fittingHeightsOf } from '../wardrobe/fitting-size-values';
import { DEFAULT_BOARD_MM } from '../make/board-stock';
import { plinthOf, wardrobePanelThickness } from '../wardrobe/carcass';
import { KITCHEN_UNITS, kitchenUnit, type KitchenUnitKey } from './kitchen-units';
import type { FurnitureCategoryId } from '../furniture/furniture-taxonomy';
import type { Purpose } from '../wardrobe/purposes';

/**
 * Kitchen presets: a unit and what it holds, offered in the Cabinets add panel. Each part is
 * [kind, share] (or [kind, share, purpose] where it starts for another purpose than the kind's own in a kitchen: a pan
 * drawer); parts share the unit's inside height in proportion, from the floor up. The plain
 * units start as a cupboard: Shelves behind a door; the others come ready made. Every unit starts closed: a door on
 * each space its fittings' own fronts leave (createKitchenDesign).
 * A preset only names a unit and its contents: sizes and rules come from the unit and fittings registries.
 * `category` files it under a taxonomy leaf other than the kitchen module's (B80: a laundry preset); the Cabinets panel's
 * sections, the phone cards and the Add sheet's tiles read it (`kitchenPresetCategory`).
 * `keeps` is what its storage is for where that is not the fitting's usual (a cleaning cupboard keeps cleaning things,
 * not plates): each part whose fitting offers that purpose starts with it, so the engine weighs what is really kept.
 */
export const KITCHEN_PRESETS = [
  { key: 'filler', unit: 'filler', name: 'Installation strip', parts: [] },
  { key: 'end-panel', unit: 'end-panel', name: 'End/Separator pane', parts: [] },
  { key: 'base', unit: 'base', name: 'Base cabinet', parts: [['cupboard', 1]] },
  { key: 'drawers', unit: 'base', name: 'Drawer unit', parts: [['drawer', 3, 'cookware'], ['drawer', 3, 'cookware'], ['drawer', 2]] },
  { key: 'oven-under', unit: 'base', name: 'Oven unit', parts: [['drawer', 14.4], ['oven', 60]] },
  { key: 'sink-top', unit: 'sink-top', name: 'Sink', parts: [] },
  { key: 'hob-top', unit: 'hob-top', name: 'Hob', parts: [] },
  { key: 'dishwasher', unit: 'base', name: 'Dishwasher', parts: [['dishwasher', 1]] },
  { key: 'fridge-under', unit: 'base', name: 'Under-counter fridge', parts: [['fridge', 1]] },
  { key: 'upper', unit: 'upper', name: 'Wall cabinet', parts: [['cupboard', 1]] },
  { key: 'shelf', unit: 'shelf', name: 'Wall shelf', parts: [] },
  { key: 'lift', unit: 'upper', name: 'Lift-up wall cabinet', parts: [['flap', 1]], size: { w: 80, h: 40 } },
  { key: 'microwave', unit: 'upper', name: 'Microwave wall unit', parts: [['microwave', 1]], size: { w: 60, h: 48 } },
  { key: 'hood', unit: 'upper', name: 'Cooker hood', parts: [['hood', 1]], size: { w: 60, h: 40 } },
  { key: 'cargo', unit: 'base', name: 'Cargo pull-out', parts: [['cargo', 1]], size: { w: 30 } },
  { key: 'corner', unit: 'base', name: 'Corner pull-out', parts: [['corner', 1]], size: { w: 100 } },
  { key: 'tall', unit: 'tall', name: 'Tall cabinet', parts: [['cupboard', 1]] },
  { key: 'cargo-tall', unit: 'tall', name: 'Tall cargo', parts: [['cargo', 160], ['cupboard', 43.4]], size: { w: 40 } },
  { key: 'fridge', unit: 'tall', name: 'Fridge housing', parts: [['fridge', 1]] },
  { key: 'fridge-tall', unit: 'tall', name: 'Tall fridge-freezer', parts: [['fridge', 1]], size: { h: 190 } },
  { key: 'oven-tower', unit: 'tall', name: 'Oven tower', parts: [['drawer', 28, 'cookware'], ['cupboard', 52.4], ['oven', 60], ['microwave', 38], ['cupboard', 25]] },
  { key: 'larder', unit: 'tall', name: 'Pantry', parts: [['pantry', 160], ['cupboard', 43.4]] },
  // B80: the laundry, filed under its own category. A pair side by side is two units: a preset fills one bay.
  { key: 'laundry-washer', unit: 'base', name: 'Washer under the worktop', parts: [['washer', 1]], category: 'laundry' },
  { key: 'laundry-dryer', unit: 'base', name: 'Dryer under the worktop', parts: [['dryer', 1]], category: 'laundry' },
  { key: 'laundry-tower', unit: 'tall', name: 'Washer and dryer tower', parts: [['washer', 85], ['basket', 33.4], ['dryer', 85]], category: 'laundry' },
  { key: 'laundry-cleaning', unit: 'tall', name: 'Cleaning cupboard', parts: [['basket', 40], ['cupboard', 163.4]], category: 'laundry', keeps: 'cleaning' },
  { key: 'laundry-baskets', unit: 'base', name: 'Laundry baskets', parts: [['basket', 1], ['basket', 1]], category: 'laundry' },
  { key: 'laundry-sink', unit: 'sink-top', name: 'Laundry sink', parts: [], category: 'laundry' },
  { key: 'laundry-wall', unit: 'upper', name: 'Laundry wall cupboard', parts: [['cupboard', 1]], category: 'laundry', keeps: 'cleaning' },
] as const satisfies readonly { key: string; unit: KitchenUnitKey; name: string; parts: readonly (readonly [string, number] | readonly [string, number, Purpose])[]; size?: { w?: number; h?: number };
  category?: FurnitureCategoryId; keeps?: Purpose }[];
export type KitchenPresetKey = typeof KITCHEN_PRESETS[number]['key'];
export type KitchenPreset = typeof KITCHEN_PRESETS[number];
export const kitchenPreset = (key: string | undefined) => KITCHEN_PRESETS.find(p => p.key === key);
/** The appliance a unit stands for (B47): a worktop fixture whose `fixture` is a fitting with the `appliance` trait (a sink
 * or hob on the worktop), else undefined. A unit of it is offered only with that fitting (`kitchenPresetOffered`). */
export const unitAppliance = (unit: string): string | undefined => {
  const fixture = kitchenUnit(unit).fixture;
  return fixture && hasTrait(fixture, 'appliance') ? fixture : undefined;
};
/** The platform's starting preset: the plain preset of the kitchen module's starting unit (the first unit type), named as
 * that unit is. Only
 * the registry's start for the kitchen-presets `starting` slot (B91): a studio's starting preset is that slot's default
 * (`startingKitchenPreset`), which it must offer (catalog-checks.ts). */
export const STARTING_KITCHEN_PRESET: KitchenPreset = KITCHEN_PRESETS.find(p => p.key === KITCHEN_UNITS[0].key)!;
/** A preset's own width and height where it differs from its unit's default (a wide, low lift-up cabinet). */
export const presetSize = (preset: object | undefined): { w?: number; h?: number } => (preset && 'size' in preset ? (preset as { size: { w?: number; h?: number } }).size : {});

/** Clear height inside a unit, between its bottom and top boards. */
export const kitchenInside = (h: number, unitKey: KitchenUnitKey = 'base', plinthHeight?: number, panelThickness = DEFAULT_BOARD_MM / 10) =>
  Math.round((h - plinthOf({ product: 'kitchen', unit: unitKey, plinthHeight }) - 2 * panelThickness) * 100) / 100;

/** Whether a kitchen unit holds only a fixed filler or corner cover panel, so it can narrow down to 5 cm. */
export const isCoverUnit = (design: { readonly product?: EditorDesign['product']; readonly n?: number | undefined; readonly secs?: readonly (readonly EditorItem[])[] | undefined }) =>
  design.product === 'kitchen' && (design.secs?.[0]?.length ?? 0) > 0 && (design.secs ?? []).slice(0, design.n ?? 1).every(s => s.length > 0 && s.every(it => hasTrait(it.k, 'filler')));

/** An empty filler or corner cover unit matching `from` in height, depth and finish, at `width` cm wide. */
export function createKitchenCover(from: EditorDesign, width: number): EditorDesign {
  const unitKey = from.unit ?? 'base', inside = kitchenInside(from.h, unitKey, from.plinthHeight, wardrobePanelThickness(from)), def = fitting('cover')!;
  const { min, max } = fittingHeightsOf(from, 'cover');
  const secs: EditorItem[][] = [[{ k: 'cover', h: Math.max(min, Math.min(max, inside)), purpose: def.purpose }], [], [], [], [], []];
  return { ...structuredClone(from), w: Math.round(width * 10) / 10, n: 1, wt: [100, 100, 100, 100, 100, 100], secs, dividers: [],
    leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelSides: undefined, endPanelThickness: undefined };
}

/** A fixed strip sized and finished to continue the source's run. */
export function createKitchenFiller(from: EditorDesign, width?: number): EditorDesign {
  const filler = createKitchenDesign('filler');
  const plinthHeight = plinthOf(from);
  return {
    ...filler, w: width ?? filler.w, h: from.h, d: from.d, fin: from.fin, materials: structuredClone(from.materials),
    ...(from.plinthHeight !== undefined || plinthHeight !== plinthOf(filler) ? { plinthHeight } : {}),
    ...(from.plinthSetback !== undefined ? { plinthSetback: from.plinthSetback } : {}),
    ...(from.frontThickness !== undefined ? { frontThickness: from.frontThickness } : {}),
    ...(from.worktopThickness !== undefined ? { worktopThickness: from.worktopThickness } : {}),
  };
}

/** A fitting's lowest and highest height: the registry's for a new unit (a kitchen unit's, where its entry gives them: a
 * drawer's), or a piece's own (`fittingHeightsOf`). */
type HeightClamp = (kind: string) => { readonly min: number; readonly max: number };
const registryHeights: HeightClamp = kind => fittingHeightsOf({ unit: 'base' }, kind);

/** Items that share `height` in proportion to their parts, rounded so they fill it exactly, each held to `clamp`. */
function shareHeight(parts: readonly (readonly [string, number] | readonly [string, number, Purpose])[], height: number, clamp: HeightClamp = registryHeights, keeps?: Purpose): EditorItem[] {
  const total = parts.reduce((s, [, share]) => s + share, 0);
  let used = 0;
  return parts.map(([k, share, own], i) => {
    const h = i === parts.length - 1 ? Math.round((height - used) * 100) / 100 : Math.round(height * share / total * 100) / 100;
    used += h;
    const { min, max } = clamp(k);
    const def = fitting(k)!, purposes: readonly Purpose[] = def.purposes;
    return { k: k as ItemKind, h: Math.max(min, Math.min(max, h)), purpose: keeps && purposes.includes(keeps) ? keeps : own ?? startingPurpose(k, true) };
  });
}

/** A new kitchen unit with the contents of a preset (or the unit's plain storage). */
export function createKitchenDesign(unitKey: KitchenUnitKey, presetKey?: string): EditorDesign {
  const unit = kitchenUnit(unitKey), preset = kitchenPreset(presetKey);
  const design = createInitialDesign();
  const secs: EditorItem[][] = [[], [], [], [], [], []];
  const own = preset && preset.unit === unitKey ? preset : undefined, size = presetSize(own), h = size.h ?? unit.h;
  secs[0] = shareHeight(own ? own.parts : unit.storage, kitchenInside(h, unitKey), registryHeights, own && 'keeps' in own ? own.keeps : undefined);
  return closed({ ...design, w: size.w ?? unit.w, h, d: unit.d, n: 1, secs, fin: 'White', materials: defaultMaterials('White'), doors: 'none', product: 'kitchen', unit: unitKey });
}

/** A new kitchen unit as it starts: closed. It hangs doors, never spaces that start open, so every space with something
 * to close takes a door by default (door-layout.ts doorLeafCount: the leaves its width needs; a kitchen space too low for
 * two hinges stays open), and so does a space its fittings' own fronts leave later. A unit whose fittings' own fronts
 * close it all (drawers, an appliance) has no space and no leaf. An installation strip, an end panel and a worktop fixture
 * have no spaces and no doors. A new unit is in the kitchen's default finish (never glass), so its doors are hinged; read
 * without the installed catalog, so a unit can be made before one is installed. */
function closed(design: EditorDesign): EditorDesign {
  const unit = kitchenUnit(design.unit);
  return unit.installation || unit.fixture ? design : { ...design, doors: 'hinged' };
}

/** A kitchen unit at height `h`, its first bay's items shared over the new inside height in the proportions they have
 * now, each held to the piece's own fitting heights; the last takes the rest. A plain unit has nothing to share. Null
 * when the items, held to their lowest, add up to more than the new inside (an oven unit 70 cm high). */
export function reshareKitchenContents(design: EditorDesign, h: number): EditorDesign | null {
  const items = design.secs[0] ?? [], unitKey = (design.unit ?? 'base') as KitchenUnitKey;
  const inside = kitchenInside(h, unitKey, design.plinthHeight, wardrobePanelThickness(design));
  const shared = shareHeight(items.map(it => [it.k, it.h] as const), inside, kind => fittingHeightsOf(design, kind));
  if (shared.reduce((sum, it) => sum + it.h, 0) > inside + .01) return null;
  const first = items.map((it, i) => ({ ...structuredClone(it), h: shared[i]!.h }));
  return { ...structuredClone(design), h, secs: [first, ...structuredClone(design.secs.slice(1))] };
}

/** A duplicate retains the cabinet's appliances, fittings, fronts, materials and construction. */
export function duplicateKitchenDesign<T extends EditorDesign>(design: T): T {
  return structuredClone(design);
}
