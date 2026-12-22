import { defineParameter, nameInSentence, type ParameterAssignContext, type ParameterDesign } from '../construction/parameter-registry';
import { KITCHEN_PRESETS } from '../kitchen/kitchen-design';
import { kitchenUnit, type KITCHEN_UNITS } from '../kitchen/kitchen-units';
import { createInitialDesign } from '../wardrobe/default-design';
import { furnitureModule, type FurnitureKind } from './furniture';
import { platformPreset } from './piece-presets';
import { camelCase, SIZE_AXES, SIZE_KINDS, sizeKindOf, type CamelCase, type SizeAxis, type SizeKind, type SizeKindKey } from './size-kinds';

import type { StudioContext } from '../catalog/studio-context';
/**
 * What size a new piece starts at, as business values (B51), generated from the size kinds and the kitchen presets:
 * - `<kind>DefaultWidth|Height|Depth`: each size kind's starting size, stamped on a new piece (catalog/stamp.ts) through
 *   `FurnitureModule.startAt`, which re-shares a kitchen unit's contents over its new height and refuses a width its
 *   contents are not made in. Registered after everything that changes a unit's height or boards and before the size
 *   limits (construction/parameters.ts), so the limits are stamped against the starting size.
 * - `<preset>PresetWidth|Height`: a kitchen preset's own size, on each axis the preset declares one;
 * - `<kind>Elevation`: how high a hanging unit hangs.
 * - `<kind>HangHeight`: how high a storage piece that may hang (a sideboard, a TV unit, C5) hangs when it is hung.
 *   These two are read at creation (`readAtCreation`) by the kitchen command through catalog/starting-values.ts.
 * Whole mm, business level only, no editor field, never saved on a piece.
 */

const AXIS_KEY = { w: 'Width', h: 'Height', d: 'Depth' } as const;
const AXIS_LABEL = { w: 'width', h: 'height', d: 'depth' } as const;
type PresetAxis = 'w' | 'h';

type StartingSizeKey<Kind extends SizeKindKey = SizeKindKey, Axis extends SizeAxis = SizeAxis> = `${Kind}Default${typeof AXIS_KEY[Axis]}`;
/** A kitchen preset that declares its own size, on a unit that is a size kind. */
type SizedPreset = Extract<typeof KITCHEN_PRESETS[number], { readonly size: object }>;
type PresetSizeKey = SizedPreset extends infer P
  ? P extends { readonly key: infer Key extends string; readonly size: infer Size }
    ? `${CamelCase<Key>}Preset${typeof AXIS_KEY[keyof Size & PresetAxis]}` : never
  : never;
/** A cabinet unit that hangs (its `elevation` above 0). */
type HangingUnit = Exclude<typeof KITCHEN_UNITS[number], { readonly elevation: 0 } | { readonly fixture: string } | { readonly installation: string }>;
type ElevationKey = `${HangingUnit['key']}UnitElevation`;

const startingSizeKey = <Kind extends SizeKindKey, Axis extends SizeAxis>(kind: Kind, axis: Axis) =>
  `${kind}Default${AXIS_KEY[axis]}` as StartingSizeKey<Kind, Axis>;
const presetSizeKey = (preset: SizedPreset, axis: PresetAxis) => `${camelCase(preset.key)}Preset${AXIS_KEY[axis]}` as PresetSizeKey;
const elevationKey = (kind: SizeKind) => `${kind.key}Elevation` as ElevationKey;

const platformOf = (kind: SizeKind, axis: SizeAxis) => ({ min: kind.platform[axis][0] * 10, max: kind.platform[axis][1] * 10, step: 1 });
const ofKind = (studioCtx: StudioContext, design: ParameterDesign, kind: SizeKind) => sizeKindOf(studioCtx, design)?.key === kind.key;
/** The size a new piece of the kind has today, in cm: a storage piece's preset's, a kitchen unit's, else a new wardrobe's. */
const registryStart = (kind: SizeKind, axis: SizeAxis) =>
  kind.preset ? platformPreset(kind.preset)!.size[axis] : kind.unit ? kitchenUnit(kind.unit)[axis] : createInitialDesign()[axis];
const kindOfUnit = (unit: string) => SIZE_KINDS.find(kind => kind.unit === unit);

/** Every starting value is in one group of a business's form. */
const GROUP = 'startingSizes';

function startingSizeParameter<const Kind extends SizeKindKey, const Axis extends SizeAxis>(kind: SizeKind<Kind>, axis: Axis) {
  const key = startingSizeKey(kind.key, axis), fallback = Math.round(registryStart(kind, axis) * 10);
  const assign = (studioCtx: StudioContext, design: ParameterDesign, mm: number, context?: ParameterAssignContext): ParameterDesign | null => {
    if (!ofKind(studioCtx, design, kind)) return null;
    const started = furnitureModule(design).startAt(studioCtx, design, { [axis]: mm / 10 });
    if (!started) context?.onReject?.('does-not-fit', `${key} ${mm} mm: a new ${kind.name} cannot start ${mm / 10} cm ${AXIS_LABEL[axis]} with what it holds`);
    return started;
  };
  return defineParameter({
    key, unit: 'mm', platform: platformOf(kind, axis), levels: ['business'], group: GROUP, field: false,
    label: `${kind.name}: default ${AXIS_LABEL[axis]}`,
    help: `The ${AXIS_LABEL[axis]} a new ${nameInSentence(kind.name)} starts at.`,
    saved: () => undefined, fallback: () => fallback,
    assign: (design, mm, studioCtx, context) => assign(studioCtx, design, mm, context),
    appliesTo: (design, studioCtx) => ofKind(studioCtx, design, kind),
  });
}

function presetSizeParameter(preset: SizedPreset, kind: SizeKind, axis: PresetAxis) {
  const own = (preset.size as { readonly w?: number; readonly h?: number })[axis]!;
  return defineParameter({
    key: presetSizeKey(preset, axis), unit: 'mm', platform: platformOf(kind, axis), levels: ['business'], group: GROUP, field: false,
    readAtCreation: true, label: `${preset.name}: ${AXIS_LABEL[axis]}`,
    help: `The ${AXIS_LABEL[axis]} the ${nameInSentence(preset.name)} preset is added at.`,
    saved: () => undefined, fallback: () => Math.round(own * 10), appliesTo: (design, studioCtx) => ofKind(studioCtx, design, kind),
  });
}

/** From just above a usual base unit with its worktop (90 cm) to the top of a normal room (decided by the orchestrator). */
const ELEVATION_PLATFORM = { min: 1000, max: 2000, step: 1 } as const;
function elevationParameter(kind: SizeKind) {
  const elevation = Math.round(kitchenUnit(kind.unit).elevation * 10);
  return defineParameter({
    key: elevationKey(kind), unit: 'mm', platform: ELEVATION_PLATFORM, levels: ['business'], group: GROUP, field: false,
    readAtCreation: true, label: `${kind.name}: height above the floor`,
    help: `How high above the floor a new ${nameInSentence(kind.name)} hangs, to its underside.`,
    saved: () => undefined, fallback: () => elevation, appliesTo: (design, studioCtx) => ofKind(studioCtx, design, kind),
  });
}

/** From a hand's width over the floor to the height a 150 cm piece can still hang under a 260 cm room's ceiling. */
const HANG_PLATFORM = { min: 100, max: 1100, step: 1 } as const;
/** Where a floating sideboard or TV unit usually hangs, to its underside: clear of the skirting and a robot cleaner. */
const HANG_HEIGHT_MM = 300;
type HangKey = `${SizeKindKey}HangHeight`;
const hangKey = (kind: SizeKind) => `${kind.key}HangHeight` as HangKey;
/** Whether a size kind's pieces may hang on a wall: a storage preset whose `stands` lists the wall. */
const hangs = (kind: SizeKind) => !!kind.preset && !!platformPreset(kind.preset)?.stands?.includes('wall');
/** A piece hung higher than a floating sideboard (a wall cupboard over a desk, a mirror cabinet over a basin, a preset's
 * `hangsAt`) may hang as high as a 40 cm cupboard can under a 260 cm room's ceiling. */
const HIGH_HANG_PLATFORM = { min: 100, max: 2200, step: 1 } as const;
function hangHeightParameter(kind: SizeKind) {
  const at = kind.preset ? platformPreset(kind.preset)?.hangsAt : undefined, mm = at === undefined ? HANG_HEIGHT_MM : at * 10;
  return defineParameter({
    key: hangKey(kind), unit: 'mm', platform: at === undefined ? HANG_PLATFORM : HIGH_HANG_PLATFORM, levels: ['business'], group: GROUP, field: false, addedLater: { defaults: { ['wardrobe' satisfies FurnitureKind]: mm } },
    readAtCreation: true, label: `${kind.name}: hanging height`,
    help: `How high above the floor a ${nameInSentence(kind.name)} hangs when it is hung on a wall, to its underside.`,
    saved: () => undefined, fallback: () => mm, appliesTo: (design, studioCtx) => ofKind(studioCtx, design, kind),
  });
}

/** The key of how high a hung piece of a size kind hangs, or none when its pieces do not hang. */
export const hangHeightKeyOf = (kind: SizeKind): HangKey | undefined => hangs(kind) ? hangKey(kind) : undefined;
/** The key of a size kind's starting size on one axis. */
export const startingSizeKeyOf = startingSizeKey;
/** The key of a kitchen preset's own size on one axis, or none when the preset declares none there or its unit is not a
 * size kind. */
export function presetSizeKeyOf(preset: { readonly key: string; readonly unit: string; readonly size?: object }, axis: PresetAxis): PresetSizeKey | undefined {
  return preset.size && axis in preset.size && kindOfUnit(preset.unit) ? presetSizeKey(preset as SizedPreset, axis) : undefined;
}
/** The key of how high a size kind hangs, or none when its unit stands on the floor. */
export const elevationKeyOf = (kind: SizeKind): ElevationKey | undefined => kind.unit && kitchenUnit(kind.unit).elevation > 0 ? elevationKey(kind) : undefined;

/** Each size kind's starting width, height and depth, in SIZE_KINDS order. */
export const STARTING_SIZE_PARAMETERS = SIZE_KINDS.flatMap(kind => SIZE_AXES.map(axis => startingSizeParameter(kind, axis)));
/** Each kitchen preset's own width and height, on the axes it declares, in KITCHEN_PRESETS order. */
export const PRESET_SIZE_PARAMETERS = (KITCHEN_PRESETS as readonly (typeof KITCHEN_PRESETS[number])[]).flatMap(preset => {
  const kind = kindOfUnit(preset.unit);
  if (!kind || !('size' in preset)) return [];
  return (['w', 'h'] as const).filter(axis => axis in preset.size).map(axis => presetSizeParameter(preset, kind, axis));
});
/** How high each hanging size kind hangs. */
export const ELEVATION_PARAMETERS = SIZE_KINDS.filter(kind => elevationKeyOf(kind)).map(elevationParameter);
/** How high each size kind whose pieces may hang hangs when hung. */
export const HANG_HEIGHT_PARAMETERS = SIZE_KINDS.filter(hangs).map(hangHeightParameter);
/** Every parameter for what size a new piece starts at, in registration order. */
export const STARTING_PARAMETERS = [...STARTING_SIZE_PARAMETERS, ...PRESET_SIZE_PARAMETERS, ...ELEVATION_PARAMETERS, ...HANG_HEIGHT_PARAMETERS];
