import type { ItemOf } from '../../../catalogue/domain/collection-items';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { defineCollection } from '../../../catalogue/domain/collection-registry';
import type { FieldDescriptor, FieldProblem } from '../../../catalogue/domain/construction/field-descriptors';
import { SIZE_AXES, SIZE_KINDS, type SizeAxis } from '../size-kinds';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { KITCHEN_PRESETS, STARTING_KITCHEN_PRESET } from './kitchen-design';
import { HOB_KINDS, type HobKind, UNSAVED_HOB_KIND, withHobKind } from '../../../design/domain/kitchen/hob-kinds';
import { KITCHEN_MODULE } from './kitchen-module';
import { KITCHEN_UNIT_TYPES, type KitchenUnitType } from './kitchen-unit-types';
import { KITCHEN_UNITS, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';

const SIZE_FIELDS = { w: ['widthCm', 'Width'], h: ['heightCm', 'Height'], d: ['depthCm', 'Depth'] } as const satisfies Record<SizeAxis, readonly [string, string]>;

/** What any kitchen unit can be on the platform (cm): the widest of the units' ranges, for the fields; the base unit's
 * own range then holds an own unit (`checkOwnUnitType`). */
const widest = (axis: SizeAxis): readonly [number, number] =>
  [Math.min(...KITCHEN_UNITS.map(unit => unit.sizes[axis][0])), Math.max(...KITCHEN_UNITS.map(unit => unit.sizes[axis][1]))];

/** A business's own kitchen unit type (B73): a platform unit under its own name, maker's code and starting size. */
const OWN_UNIT_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 40 },
  { kind: 'text', key: 'code', label: 'Code', maxLength: 12, optional: true, help: 'A maker\'s catalogue code, such as B45, shown before the name.' },
  { kind: 'text', key: 'description', label: 'Description', maxLength: 80, optional: true, help: 'Absent: the description of the unit it is based on.' },
  // A fixed list of the platform's units, not a collection reference: an own unit is never a base, and a field cannot
  // point at its own collection (a resolution cycle). Read from the registry, never copied.
  { kind: 'choice', key: 'basedOn', label: 'Based on', help: 'The platform unit it is: its fittings, worktop, plinth, sizes and rules.',
    from: { options: KITCHEN_UNITS.map(unit => ({ value: unit.key, label: unit.name })) } },
  ...SIZE_AXES.map((axis): FieldDescriptor => {
    const [min, max] = widest(axis);
    return { kind: 'number', key: SIZE_FIELDS[axis][0], label: SIZE_FIELDS[axis][1], unit: 'cm', step: .1, optional: true, min, max,
      help: 'The size a new one starts at. Absent: the starting size of the unit it is based on.' };
  }),
];

function buildOwnUnitType(values: Readonly<Record<string, unknown>>, id: string): KitchenUnitType {
  const base = KITCHEN_UNIT_TYPES.find(type => type.id === values['basedOn'])!;
  const ownSize = Object.fromEntries(SIZE_AXES.flatMap(axis => {
    const cm = values[SIZE_FIELDS[axis][0]];
    return typeof cm === 'number' ? [[axis, cm]] : [];
  })) as Partial<Record<SizeAxis, number>>;
  const code = values['code'] as string | undefined;
  return {
    id, unit: base.unit, name: values['name'] as string, description: (values['description'] as string | undefined) ?? base.description,
    ...(code !== undefined ? { code } : {}), ownSize,
  };
}

/** Each own size inside its base unit's range. A unit a workshop does not size (a filler, end panel, sink, hob or shelf:
 * no size kind) takes no own size, since nothing would start a new one at it. */
function checkOwnUnitType(type: KitchenUnitType): FieldProblem[] {
  const unit = kitchenUnit(type.unit), sized = SIZE_KINDS.some(kind => kind.unit === unit.key);
  return SIZE_AXES.flatMap(axis => {
    const cm = type.ownSize?.[axis], [min, max] = unit.sizes[axis];
    if (cm === undefined) return [];
    if (!sized) return [{ path: SIZE_FIELDS[axis][0], message: `a ${unit.name} keeps its own size: leave it out` }];
    return cm >= min && cm <= max ? [] : [{ path: SIZE_FIELDS[axis][0], message: `must be between ${min} and ${max} for a ${unit.name}` }];
  });
}

export const KITCHEN_UNITS_COLLECTION = defineCollection<KitchenUnitType, 'kitchen-units'>({
  key: 'kitchen-units', label: 'Kitchen unit types',
  items: () => KITCHEN_UNIT_TYPES,
  idOf: type => type.id, labelOf: type => type.name,
  ownItem: { fields: OWN_UNIT_FIELDS, build: buildOwnUnitType, check: checkOwnUnitType },
});

/** The slot of the preset a kitchen starts from (B91): a session that starts with a kitchen, a kitchen starter link and the
 * Add sheet's Kitchen tile start one unit of it. A studio's choice, read at creation (`startingKitchenPreset(catalog)`, below). */
export const STARTING_KITCHEN_SLOT = 'starting';

export const KITCHEN_PRESETS_COLLECTION = defineCollection({
  key: 'kitchen-presets', label: 'Kitchen presets',
  items: () => KITCHEN_PRESETS,
  idOf: preset => preset.key, labelOf: preset => preset.name,
  slots: [{
    key: STARTING_KITCHEN_SLOT, label: 'Starting preset', kinds: kind => kind === KITCHEN_MODULE.key, readAtCreation: true,
    platformDefault: () => STARTING_KITCHEN_PRESET.key,
  }],
});

/** The preset a kitchen starts from under a business's catalog: its `starting` default (B91). */
export function startingKitchenPreset(studioCtx: Pick<StudioContext, 'stamp'>): string | undefined {
  return studioCtx.stamp.collections.get('kitchen-presets').defaultFor(STARTING_KITCHEN_SLOT, KITCHEN_MODULE.key);
}

/** The slot of the kind of hob a new hob is: only a piece with a hob has one, so it is read where one is made (`withStartingHob`). */
const STARTING_HOB_SLOT = 'starting';
/** The kinds of hob a person may choose (hob-kinds.ts); a new hob is the slot's default. */
export const HOB_KINDS_COLLECTION = defineCollection({
  key: 'hob-kinds', label: 'Kinds of hob',
  items: () => HOB_KINDS,
  idOf: kind => kind.key, labelOf: kind => kind.label,
  slots: [{
    key: STARTING_HOB_SLOT, label: 'New hob', kinds: kind => kind === KITCHEN_MODULE.key, readAtCreation: true,
    platformDefault: () => UNSAVED_HOB_KIND,
  }],
});
/** The kind of hob a new one is here, read at creation from the studio's catalog. */
export const startingHobKind = (studioCtx: Pick<StudioContext, 'stamp'>): HobKind =>
  (studioCtx.stamp.collections.get('hob-kinds').defaultFor(STARTING_HOB_SLOT, KITCHEN_MODULE.key) ?? UNSAVED_HOB_KIND) as HobKind;
/** A new unit with the kind of hob a new one is here, where it has a hob. */
export const withStartingHob = (studioCtx: Pick<StudioContext, 'stamp'>, design: EditorDesign): EditorDesign => withHobKind(design, startingHobKind(studioCtx));

declare module '../../../catalogue/domain/collection-items' {
  interface CollectionItems {
    'kitchen-units': KitchenUnitType;
    'kitchen-presets': ItemOf<typeof KITCHEN_PRESETS_COLLECTION>;
    'hob-kinds': ItemOf<typeof HOB_KINDS_COLLECTION>;
  }
}
