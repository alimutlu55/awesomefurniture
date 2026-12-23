import type { ParameterKey } from '../construction/parameters';
import { furnitureModule } from '../furniture';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { SIZE_AXES, SIZE_KINDS, sizeKindOf, storageKindOf, type SizeAxis } from '../size-kinds';
import { elevationKeyOf, hangHeightKeyOf, presetSizeKeyOf, startingSizeKeyOf } from '../starting-size-parameters';
import { createKitchenDesign, presetSize, type KITCHEN_PRESETS } from '../kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../../../design/domain/kitchen/kitchen-units';
import type { KitchenUnitType } from '../kitchen/kitchen-unit-types';
import { createInitialDesign, presetDesign } from '../wardrobe/default-design';
import { basePresetOf, piecePreset, type PiecePreset } from '../piece-presets';
import { stripWidthKeyOf } from '../construction/strip-parameters';
import { WALL_STRIP_MM, type StripSide } from '../wardrobe/wall-strips';
import type { ResolvedParameters } from '../../../setup/domain/parameters-section';

import type { KnownItems } from '../../../catalogue/domain/known-items';
import { resolvingContext } from '../../../catalogue/domain/resolving-context';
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
const furnitureOf = (unit: KitchenUnitKey, known: KnownItems) => furnitureTraits(createKitchenDesign(resolvingContext(known), unit)).key;

/** For each axis on which a preset declares its own size: its unit kind's starting-size key, and the business's preset
 * size for kitchens, else the preset's own (mm). A plain preset gives none. */
export function presetStartingValues(preset: KitchenPreset, parameters: ResolvedParameters, known: KnownItems): OwnStartingValues {
  const kind = kindOfUnit(preset.unit), own: Partial<Record<SizeAxis, number>> = presetSize(preset);
  if (!kind) return {};
  const furniture = furnitureOf(preset.unit, known);
  return Object.fromEntries((['w', 'h'] as const).flatMap(axis => {
    const key = presetSizeKeyOf(preset, axis);
    if (!key || own[axis] === undefined) return [];
    return [[startingSizeKeyOf(kind.key, axis), parameters.get(key).defaultFor(furniture) ?? Math.round(own[axis] * 10)]];
  }));
}

/** What a new unit of a business's own unit type starts at (B73), for the stamp's `own`: on each axis it sets, its own size
 * under its base unit's starting-size key, so it wins over the business's starting size for that unit. A unit with no
 * size kind takes none (the own item's check refuses one). */
export function unitTypeStartingValues(type: Pick<KitchenUnitType, 'unit' | 'ownSize'>): OwnStartingValues {
  const kind = kindOfUnit(type.unit);
  if (!kind) return {};
  return Object.fromEntries(SIZE_AXES.flatMap(axis => {
    const cm = type.ownSize?.[axis];
    return cm === undefined ? [] : [[startingSizeKeyOf(kind.key, axis), Math.round(cm * 10)]];
  }));
}

/** What a new storage piece of `preset` starts at (B53), for the stamp's `own`: on each axis of its size kind (its
 * base's, for a business's own preset, B63) the size the business gave the preset itself (`ownSize`), else the kind's
 * business starting size, else the preset's own size (mm). So an own preset's size wins over the business's starting size
 * for its base, as a kitchen preset's does. A storage piece's size is exact, as a kitchen preset's is: the stamp's plinth
 * raises a piece, and its starting size, stamped after the plinth, brings it back to the size it starts at. */
export function storageStartingValues(preset: string, parameters: ResolvedParameters, known: KnownItems): OwnStartingValues {
  const found = piecePreset(resolvingContext(known), preset);
  return found ? presetStorageStartingValues(found, parameters) : {};
}

/** `storageStartingValues` of a preset in hand (the catalog checks hold a resolved one before any catalog is installed). */
export function presetStorageStartingValues(preset: PiecePreset, parameters: ResolvedParameters): OwnStartingValues {
  const kind = storageKindOf(basePresetOf(preset));
  if (!kind) return {};
  const design = presetDesign(preset), furniture = furnitureTraits(design).key;
  return Object.fromEntries(SIZE_AXES.map(axis => {
    const key = startingSizeKeyOf(kind.key, axis), own = preset.ownSize?.[axis];
    return [key, own !== undefined ? Math.round(own * 10) : parameters.get(key).defaultFor(furniture) ?? Math.round(design[axis] * 10)];
  }));
}

/** The outer size (cm) a new storage piece of `preset` starts at: `storageStartingValues` read back per axis (B23, the Sketch
 * catalogue's storage templates; B63, the Add sheet's cards), so a template, a card and a piece from the Add sheet start
 * the same size. A preset nothing knows starts as a plain wardrobe (`createEditorState`). */
export function storageStartingSize(preset: string, parameters: ResolvedParameters, known: KnownItems): Record<SizeAxis, number> {
  const found = piecePreset(resolvingContext(known), preset);
  if (!found) { const { w, h, d } = createInitialDesign(); return { w, h, d }; }
  return presetStorageStartingSize(found, parameters);
}

/** `storageStartingSize` of a preset in hand. */
export function presetStorageStartingSize(preset: PiecePreset, parameters: ResolvedParameters): Record<SizeAxis, number> {
  const kind = storageKindOf(basePresetOf(preset)), own = presetStorageStartingValues(preset, parameters), design = presetDesign(preset);
  return Object.fromEntries(SIZE_AXES.map(axis => {
    const mm = kind ? own[startingSizeKeyOf(kind.key, axis)] : undefined;
    return [axis, mm === undefined ? design[axis] : mm / 10];
  })) as Record<SizeAxis, number>;
}

/** How high a new unit of `unitKey` hangs (cm): the business's height for kitchens, else the unit's registry elevation. A
 * unit with no such parameter (a sink, a shelf, a floor unit) keeps the registry's. */
export function startingElevation(unitKey: KitchenUnitKey, parameters: ResolvedParameters, known: KnownItems): number {
  const kind = kindOfUnit(unitKey), key = kind ? elevationKeyOf(kind) : undefined;
  const mm = key ? parameters.get(key).defaultFor(furnitureOf(unitKey, known)) : undefined;
  return mm === undefined ? kitchenUnit(unitKey).elevation : mm / 10;
}

/** How high a piece hangs when it is hung on a wall (cm, to its underside): its size kind's hanging height under the
 * business, none for a piece whose kind does not hang (a kitchen wall unit hangs where it was added). */
export function hangingHeight(design: Parameters<typeof sizeKindOf>[1], parameters: ResolvedParameters, known: KnownItems): number | undefined {
  const kind = sizeKindOf(resolvingContext(known), design), key = kind ? hangHeightKeyOf(kind) : undefined;
  const mm = key ? parameters.get(key).defaultFor(furnitureTraits(design as never).key) : undefined;
  return mm === undefined ? undefined : mm / 10;
}

/** How wide a filler strip on this side of a piece is when it is put on (cm): the business's usual width. */
export function startingStrip(design: Parameters<typeof furnitureTraits>[0], side: StripSide, parameters: ResolvedParameters): number {
  return (parameters.get(stripWidthKeyOf(side)).defaultFor(furnitureTraits(design).key) ?? WALL_STRIP_MM.usual) / 10;
}

/** The size a new unit of `preset` will have (cm): its new design, with on each axis the value the stamp would apply (the
 * preset's own from `presetStartingValues`, else the business's unit default) through the module's `startAt`. An axis
 * the piece refuses keeps its size. */
export function presetStartingSize(preset: KitchenPreset, parameters: ResolvedParameters, known: KnownItems): { w: number; h: number; d: number } {
  let design = createKitchenDesign(resolvingContext(known), preset.unit, preset.key);
  const kind = kindOfUnit(preset.unit), own = presetStartingValues(preset, parameters, known), module = furnitureModule(design);
  for (const axis of kind ? SIZE_AXES : []) {
    const key = startingSizeKeyOf(kind!.key, axis);
    const mm = Object.hasOwn(own, key) ? own[key] : parameters.get(key).defaultFor(module.key);
    if (mm === undefined) continue;
    design = module.startAt(resolvingContext(known), design, { [axis]: mm / 10 }) ?? design;
  }
  return { w: design.w, h: design.h, d: design.d };
}
