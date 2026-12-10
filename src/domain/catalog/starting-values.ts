import type { ParameterKey } from '../construction/parameters';
import { furnitureModule } from '../furniture/furniture';
import { SIZE_AXES, SIZE_KINDS, type SizeAxis } from '../furniture/size-kinds';
import { elevationKeyOf, presetSizeKeyOf, startingSizeKeyOf } from '../furniture/starting-size-parameters';
import { createKitchenDesign, presetSize, type KITCHEN_PRESETS } from '../kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../kitchen/kitchen-units';
import type { PiecePresetId } from '../furniture/piece-presets';
import { createInitialDesign, createPresetDesign } from '../wardrobe/default-design';
import type { ResolvedParameters } from './parameters-section';

/**
 * What a new kitchen unit (B51) or storage piece (B53) starts at under a business, for its creator (the kitchen command,
 * `createEditorState`) and the catalog checks. A preset's own size wins over its unit's starting size: the creator hands it to the stamp as the piece's own
 * value for that starting-size parameter (`stampNewPiece`'s `own`). Reads the business's resolved parameters it is given,
 * never the registries' numbers retyped, and not the active catalog: the catalog checks read it while a catalog resolves
 * (the kitchen command asks `kitchenUnitStart` in stamp.ts, which reads the active catalog).
 */

type KitchenPreset = Pick<typeof KITCHEN_PRESETS[number], 'key' | 'unit'> & { readonly size?: object };
/** Values a new piece starts with instead of the business's defaults for those parameters, by parameter key (mm). */
export type OwnStartingValues = Readonly<Partial<Record<ParameterKey, number>>>;

const kindOfUnit = (unit: string) => SIZE_KINDS.find(kind => kind.unit === unit);
/** The furniture kind a kitchen unit's business defaults are kept under, asked of its new design. */
const furnitureOf = (unit: KitchenUnitKey) => furnitureModule(createKitchenDesign(unit)).key;

/** For each axis on which a preset declares its own size: its unit kind's starting-size key, and the business's preset
 * size for kitchens, else the preset's own (mm). A plain preset gives none. */
export function presetStartingValues(preset: KitchenPreset, parameters: ResolvedParameters): OwnStartingValues {
  const kind = kindOfUnit(preset.unit), own: Partial<Record<SizeAxis, number>> = presetSize(preset);
  if (!kind) return {};
  const furniture = furnitureOf(preset.unit);
  return Object.fromEntries((['w', 'h'] as const).flatMap(axis => {
    const key = presetSizeKeyOf(preset, axis);
    if (!key || own[axis] === undefined) return [];
    return [[startingSizeKeyOf(kind.key, axis), parameters.get(key).defaultFor(furniture) ?? Math.round(own[axis] * 10)]];
  }));
}

/** What a new storage piece of `preset` starts at (B53), for the stamp's `own`: on each axis its size kind's business
 * starting size, else the preset's own size (mm). A storage piece's size is exact, as a kitchen preset's is: the stamp's
 * plinth raises a piece, and its starting size, stamped after the plinth, brings it back to the size it starts at. */
export function storageStartingValues(preset: PiecePresetId, parameters: ResolvedParameters): OwnStartingValues {
  const kind = SIZE_KINDS.find(kind => kind.preset === preset), design = createPresetDesign(preset);
  if (!kind || !design) return {};
  const furniture = furnitureModule(design).key;
  return Object.fromEntries(SIZE_AXES.map(axis => {
    const key = startingSizeKeyOf(kind.key, axis);
    return [key, parameters.get(key).defaultFor(furniture) ?? Math.round(design[axis] * 10)];
  }));
}

/** The outer size (cm) a new storage piece of `preset` starts at: `storageStartingValues` read back per axis (B23, the Sketch
 * catalogue's storage templates), so a template and a piece from the Add sheet start the same size. */
export function storageStartingSize(preset: PiecePresetId, parameters: ResolvedParameters): Record<SizeAxis, number> {
  const kind = SIZE_KINDS.find(kind => kind.preset === preset), own = storageStartingValues(preset, parameters);
  // A preset nothing knows starts as a plain wardrobe (`createEditorState`).
  const design = createPresetDesign(preset) ?? createInitialDesign();
  return Object.fromEntries(SIZE_AXES.map(axis => {
    const mm = kind ? own[startingSizeKeyOf(kind.key, axis)] : undefined;
    return [axis, mm === undefined ? design[axis] : mm / 10];
  })) as Record<SizeAxis, number>;
}

/** How high a new unit of `unitKey` hangs (cm): the business's height for kitchens, else the unit's registry elevation. A
 * unit with no such parameter (a sink, a shelf, a floor unit) keeps the registry's. */
export function startingElevation(unitKey: KitchenUnitKey, parameters: ResolvedParameters): number {
  const kind = kindOfUnit(unitKey), key = kind ? elevationKeyOf(kind) : undefined;
  const mm = key ? parameters.get(key).defaultFor(furnitureOf(unitKey)) : undefined;
  return mm === undefined ? kitchenUnit(unitKey).elevation : mm / 10;
}

/** The size a new unit of `preset` will have (cm): its new design, with on each axis the value the stamp would apply (the
 * preset's own from `presetStartingValues`, else the business's unit default) through the module's `startAt`. An axis
 * the piece refuses keeps its size. */
export function presetStartingSize(preset: KitchenPreset, parameters: ResolvedParameters): { w: number; h: number; d: number } {
  let design = createKitchenDesign(preset.unit, preset.key);
  const kind = kindOfUnit(preset.unit), own = presetStartingValues(preset, parameters), module = furnitureModule(design);
  for (const axis of kind ? SIZE_AXES : []) {
    const key = startingSizeKeyOf(kind!.key, axis);
    const mm = Object.hasOwn(own, key) ? own[key] : parameters.get(key).defaultFor(module.key);
    if (mm === undefined) continue;
    design = module.startAt(design, { [axis]: mm / 10 }) ?? design;
  }
  return { w: design.w, h: design.h, d: design.d };
}
