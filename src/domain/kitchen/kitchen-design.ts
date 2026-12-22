import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import { createInitialDesign } from '../wardrobe/default-design';
import { defaultMaterials } from '../materials/configured-materials';
import { frontStacks, proportionFronts } from '../wardrobe/drawer-stacks';
import { fitting, hasTrait } from '../wardrobe/fittings';
import { fittingHeightsOf } from '../wardrobe/fitting-size-values';
import { plinthOf, wardrobePanelThickness } from '../wardrobe/carcass';
import { KITCHEN_UNITS, kitchenUnit, type KitchenUnitKey } from './kitchen-units';
import type { FurnitureCategoryId } from '../furniture/furniture-taxonomy';
import type { Purpose } from '../wardrobe/purposes';
import { kitchenInside, shareHeight } from './kitchen-fill';
import { buildPreset } from '../furniture/preset-builder';
import type { CabinetPresetForm } from '../furniture/cabinet-preset';
import type { StudioContext } from '../catalog/studio-context';
export { kitchenInside } from './kitchen-fill';

/**
 * Kitchen presets: a unit and what it holds, offered in the Cabinets add panel. Each part is
 * [kind, share] (or [kind, share, purpose] where it starts for another purpose than the kind's own in a kitchen: a pan
 * drawer); parts share the unit's inside height in proportion, from the floor up. The plain
 * units start empty; the others come ready made. Every unit starts closed: a door on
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
  { key: 'base', unit: 'base', name: 'Base cabinet', parts: [] },
  { key: 'drawers', unit: 'base', name: 'Drawer unit', parts: [['drawer', 3, 'cookware'], ['drawer', 3, 'cookware'], ['drawer', 2]] },
  { key: 'oven-under', unit: 'base', name: 'Oven unit', parts: [['drawer', 14.4], ['oven', 60]] },
  { key: 'sink-top', unit: 'sink-top', name: 'Sink', parts: [] },
  { key: 'hob-top', unit: 'hob-top', name: 'Hob', parts: [] },
  { key: 'dishwasher', unit: 'base', name: 'Dishwasher', parts: [['dishwasher', 1]] },
  { key: 'fridge-under', unit: 'base', name: 'Under-counter fridge', parts: [['fridge', 1]] },
  { key: 'wine-cooler', unit: 'base', name: 'Wine cooler', parts: [['wine', 1]], size: { w: 30 } },
  { key: 'bar-counter', unit: 'base', name: 'Bar-height cabinet', parts: [], size: { h: 100 } },
  { key: 'upper', unit: 'upper', name: 'Wall cabinet', parts: [] },
  { key: 'shelf', unit: 'shelf', name: 'Wall shelf', parts: [] },
  { key: 'lift', unit: 'upper', name: 'Lift-up wall cabinet', parts: [['flap', 1]], size: { w: 80, h: 40 } },
  { key: 'microwave', unit: 'upper', name: 'Microwave wall unit', parts: [['microwave', 1]], size: { w: 60, h: 48 } },
  { key: 'hood', unit: 'upper', name: 'Cooker hood', parts: [['hood', 1]], size: { w: 60, h: 40 } },
  { key: 'cargo', unit: 'base', name: 'Cargo pull-out', parts: [['cargo', 1]], size: { w: 30 } },
  { key: 'bins', unit: 'base', name: 'Waste bins', parts: [['bins', 1]] },
  { key: 'corner', unit: 'base', name: 'Corner pull-out', parts: [['corner', 1]], size: { w: 100 } },
  { key: 'tall', unit: 'tall', name: 'Tall cabinet', parts: [] },
  { key: 'cargo-tall', unit: 'tall', name: 'Tall cargo', parts: [['cargo', 160], ['', 43.4]], size: { w: 40 } },
  { key: 'fridge', unit: 'tall', name: 'Fridge housing', parts: [['fridge', 1]] },
  { key: 'fridge-tall', unit: 'tall', name: 'Tall fridge-freezer', parts: [['fridge', 1]], size: { h: 190 } },
  { key: 'oven-tower', unit: 'tall', name: 'Oven tower', parts: [['drawer', 29, 'cookware'], ['drawer', 29, 'cookware'], ['oven', 60], ['microwave', 38], ['', 47.4]] },
  { key: 'larder', unit: 'tall', name: 'Pantry', parts: [['pantry', 160], ['', 43.4]] },
  // B80: the laundry, filed under its own category. A pair side by side is two units: a preset fills one bay.
  { key: 'laundry-washer', unit: 'base', name: 'Washer under the worktop', parts: [['washer', 1]], category: 'laundry' },
  { key: 'laundry-dryer', unit: 'base', name: 'Dryer under the worktop', parts: [['dryer', 1]], category: 'laundry' },
  { key: 'laundry-tower', unit: 'tall', name: 'Washer and dryer tower', parts: [['washer', 85], ['basket', 33.4], ['dryer', 85]], category: 'laundry' },
  { key: 'laundry-cleaning', unit: 'tall', name: 'Cleaning cupboard', parts: [['basket', 40], ['', 163.4]], category: 'laundry', keeps: 'cleaning' },
  { key: 'laundry-baskets', unit: 'base', name: 'Laundry baskets', parts: [['basket', 1], ['basket', 1]], category: 'laundry' },
  { key: 'laundry-sink', unit: 'sink-top', name: 'Laundry sink', parts: [], category: 'laundry' },
  { key: 'laundry-wall', unit: 'upper', name: 'Laundry wall cupboard', parts: [], category: 'laundry', keeps: 'cleaning' },
] as const satisfies readonly (CabinetPresetForm & { key: string; unit: KitchenUnitKey; parts: readonly (readonly [string, number] | readonly [string, number, Purpose])[];
  size?: { w?: number; h?: number }; category?: FurnitureCategoryId })[];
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


/** Whether a kitchen unit holds only a fixed filler or corner cover panel, so it can narrow down to 5 cm. */
export const isCoverUnit = (design: { readonly product?: EditorDesign['product']; readonly n?: number | undefined; readonly secs?: readonly (readonly EditorItem[])[] | undefined }) =>
  design.product === 'kitchen' && (design.secs?.[0]?.length ?? 0) > 0 && (design.secs ?? []).slice(0, design.n ?? 1).every(s => s.length > 0 && s.every(it => hasTrait(it.k, 'filler')));

/** An empty filler or corner cover unit matching `from` in height, depth and finish, at `width` cm wide. */
export function createKitchenCover(studioCtx: StudioContext, from: EditorDesign, width: number): EditorDesign {
  const unitKey = from.unit ?? 'base', inside = kitchenInside(from.h, unitKey, from.plinthHeight, wardrobePanelThickness(studioCtx, from)), def = fitting('cover')!;
  const { min, max } = fittingHeightsOf(from, 'cover');
  const secs: EditorItem[][] = [[{ k: 'cover', h: Math.max(min, Math.min(max, inside)), purpose: def.purpose }], [], [], [], [], []];
  return { ...structuredClone(from), w: Math.round(width * 10) / 10, n: 1, wt: [100, 100, 100, 100, 100, 100], secs, dividers: [],
    leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelSides: undefined, endPanelThickness: undefined };
}

/** A fixed strip sized and finished to continue the source's run. */
export function createKitchenFiller(studioCtx: StudioContext, from: EditorDesign, width?: number): EditorDesign {
  const filler = createKitchenDesign(studioCtx, 'filler');
  const plinthHeight = plinthOf(from);
  return {
    ...filler, w: width ?? filler.w, h: from.h, d: from.d, fin: from.fin, materials: structuredClone(from.materials),
    ...(from.plinthHeight !== undefined || plinthHeight !== plinthOf(filler) ? { plinthHeight } : {}),
    ...(from.plinthSetback !== undefined ? { plinthSetback: from.plinthSetback } : {}),
    ...(from.frontThickness !== undefined ? { frontThickness: from.frontThickness } : {}),
    ...(from.worktopThickness !== undefined ? { worktopThickness: from.worktopThickness } : {}),
  };
}



/** Whether a unit stands at a height its preset gave it for a reason of its own (a bar), not at its kind's usual one: read
 * from the unit as it is, which does not keep the preset it came from. */
export const atPresetHeight = (design: Pick<EditorDesign, 'unit' | 'h' | 'secs'>) => KITCHEN_PRESETS.some(preset => preset.unit === design.unit
  && presetSize(preset).h === design.h && (preset.parts as readonly (readonly [string, ...unknown[]])[]).map(([kind]) => kind).join() === design.secs.flat().map(item => item.k).join());

/** A new kitchen unit with the contents of a preset (or the unit's plain storage), or `empty`. */
export function createKitchenDesign(studioCtx: StudioContext, unitKey: KitchenUnitKey, presetKey?: string, empty = false): EditorDesign {
  const unit = kitchenUnit(unitKey), preset = kitchenPreset(presetKey);
  const design = createInitialDesign();
  const secs: EditorItem[][] = [[], [], [], [], [], []];
  const own = preset && preset.unit === unitKey ? preset : undefined, size = presetSize(own), h = size.h ?? unit.h;
  const base: EditorDesign = { ...design, w: size.w ?? unit.w, h, d: unit.d, n: 1, secs, fin: 'White', materials: defaultMaterials('White'), doors: 'none', product: 'kitchen', unit: unitKey };
  // The one preset builder (preset-builder.ts): the preset's parts, else the unit's plain storage, fill its opening.
  // `empty`: its empty carcass, which every category offers (C5): the unit with nothing fitted and no door.
  return empty ? { ...base, doors: 'none' } : buildPreset(studioCtx, own ?? { name: unit.name, parts: unit.storage }, base).design;
}


/** A kitchen unit at height `h`, its first bay's items and the room left empty between and above them shared over the new
 * inside height in the proportions they have now, each item held to the piece's own fitting heights; what stands over
 * empty room keeps standing over it (`y`). A plain unit has nothing to share. Null when the items, held to their lowest,
 * add up to more than the new inside (an oven unit 70 cm high). */
export function reshareKitchenContents(studioCtx: StudioContext, design: EditorDesign, h: number): EditorDesign | null {
  const items = design.secs[0] ?? [], unitKey = (design.unit ?? 'base') as KitchenUnitKey, stock = wardrobePanelThickness(studioCtx, design);
  if (!items.length) return { ...structuredClone(design), h };
  const inside = kitchenInside(h, unitKey, design.plinthHeight, stock), was = kitchenInside(design.h, unitKey, design.plinthHeight, stock);
  // The bay from the floor up: each item, and the empty room under it and over the last.
  const parts: [string, number][] = [];
  let at = 0;
  for (const it of items) {
    const y0 = Number.isFinite(it.y) ? it.y! : at;
    if (y0 > at + .01) parts.push(['', y0 - at]);
    parts.push([it.k, it.h]);
    at = Math.max(at, y0 + it.h);
  }
  if (was > at + .01) parts.push(['', was - at]);
  const shared = shareHeight(parts, inside, kind => fittingHeightsOf(design, kind));
  if (shared.reduce((sum, it) => sum + it.h, 0) > inside + .01 || shared.some(it => (it.y ?? 0) + it.h > inside + .01)) return null;
  const first = items.map((it, i) => {
    const { y: _was, ...rest } = structuredClone(it), y = shared[i]!.y;
    return { ...rest, h: shared[i]!.h, ...(y !== undefined ? { y } : {}) };
  });
  const next: EditorDesign = { ...structuredClone(design), h, secs: [first, ...structuredClone(design.secs.slice(1))] };
  // Its drawers' fronts keep the proportions they had, so drawers alike stay alike at any height.
  const before = frontStacks(studioCtx, design);
  next.secs = proportionFronts(next, frontStacks(studioCtx, next), stack => before.find(s => s.items.join() === stack.items.join())?.fronts ?? stack.fronts);
  return next;
}

/** A duplicate retains the cabinet's appliances, fittings, fronts, materials and construction. */
export function duplicateKitchenDesign<T extends EditorDesign>(design: T): T {
  return structuredClone(design);
}
