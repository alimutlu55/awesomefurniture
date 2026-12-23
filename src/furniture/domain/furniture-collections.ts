import type { ItemOf } from '../../catalogue/domain/collection-items';
import { decorCatalog } from '../../catalogue/domain/materials/decor-catalog';
import type { OffersFitting } from './wardrobe/fitting-offer';
import { defineCollection } from '../../catalogue/domain/collection-registry';
import { FURNITURE } from './furniture';
import type { FieldDescriptor, FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import { PIECE_PRESETS, type PiecePreset } from './piece-presets';
import { FURNITURE_CATEGORIES, ROOMS, type FurnitureCategoryId } from '../../design/domain/furniture/furniture-taxonomy';
import { SIZE_AXES, STORAGE_PLATFORM, storageKindOf, type SizeAxis } from './size-kinds';
import type { SketchNode } from '../../design/domain/sketch/sketch';
import { sketchNodeShapeProblems } from '../../design/domain/sketch/sketch-shape';
import { presetLayoutProblems } from './preset-layout';

import type { StudioContext } from '../../catalogue/domain/studio-context';
const SIZE_FIELDS = { w: ['widthCm', 'Width'], h: ['heightCm', 'Height'], d: ['depthCm', 'Depth'] } as const satisfies Record<SizeAxis, readonly [string, string]>;

/** A business's own storage preset (B63): a platform preset under its own name, place and starting size. */
const OWN_PRESET_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 40 },
  { kind: 'text', key: 'description', label: 'Description', maxLength: 80, optional: true, help: 'Absent: the description of the piece it is based on.' },
  // A fixed list of the platform's presets, not a collection reference: a piece-preset field cannot point at its own
  // collection (a resolution cycle), and an own preset is never a base. Read from the registry, never copied.
  { kind: 'choice', key: 'basedOn', label: 'Based on', help: 'The platform piece it is: its fittings, what it holds, its fronts and look.',
    from: { options: PIECE_PRESETS.map(preset => ({ value: preset.id, label: preset.name })) } },
  { kind: 'choice', key: 'category', label: 'Category', from: { collection: 'furniture-categories' } },
  ...SIZE_AXES.map((axis): FieldDescriptor => ({
    kind: 'number', key: SIZE_FIELDS[axis][0], label: SIZE_FIELDS[axis][1], unit: 'cm', step: 1, optional: true,
    min: STORAGE_PLATFORM[axis][0], max: STORAGE_PLATFORM[axis][1], help: 'The size a new one starts at. Absent: the starting size of the piece it is based on.',
  })),
  // B74: what a new one opens with, in the design spec's `layout` form, held to the piece it would make (checkOwnPreset).
  { kind: 'shaped', problems: sketchNodeShapeProblems, key: 'layout', label: 'Layout', optional: true, help: 'The boards, fills and fronts a new one opens with. Absent: the layout of the piece it is based on (a dressing unit has one, B81), else it starts empty.' },
  { kind: 'choice', key: 'frontStyle', label: 'Front style', optional: true, from: { collection: 'front-styles' }, help: 'Absent: the business\'s own default.' },
  { kind: 'choice', key: 'handle', label: 'Handle', optional: true, from: { collection: 'handles' }, help: 'Absent: the business\'s own default.' },
];

const basePreset = (id: unknown) => PIECE_PRESETS.find(preset => preset.id === id)!;

function buildOwnPreset(values: Readonly<Record<string, unknown>>, id: string): PiecePreset {
  // Its base's layout is the base's, drawn at the base's size: an own preset opens with its own layout or none (B74).
  const { layout: _baseLayout, ...base } = basePreset(values['basedOn']);
  const ownSize = Object.fromEntries(SIZE_AXES.flatMap(axis => {
    const cm = values[SIZE_FIELDS[axis][0]];
    return typeof cm === 'number' ? [[axis, cm]] : [];
  })) as Partial<Record<SizeAxis, number>>;
  return {
    ...base, id, name: values['name'] as string, description: (values['description'] as string | undefined) ?? base.description,
    category: values['category'] as FurnitureCategoryId, basedOn: base.id, size: { ...base.size, ...ownSize }, ownSize,
    ...optional('layout', values['layout'] as SketchNode | undefined),
    ...optional('frontStyle', values['frontStyle'] as string | undefined),
    ...optional('handle', values['handle'] as string | undefined),
  };
}

const optional = <K extends string, V>(key: K, value: V | undefined) => (value === undefined ? {} : { [key]: value }) as Partial<Record<K, V>>;

/** An own size inside its base's kind's platform range (a TV unit may be 50 cm high, a chest no lower than 60), and a
 * layout that fits the piece it would make, with the fittings its base takes (B74, preset-layout.ts). */
function checkOwnPreset(studioCtx: StudioContext, preset: PiecePreset): FieldProblem[] {
  const kind = preset.basedOn && storageKindOf(preset.basedOn);
  if (!kind) return [];
  const sizes = SIZE_AXES.flatMap(axis => {
    const cm = preset.ownSize?.[axis], [min, max] = kind.platform[axis];
    return cm === undefined || (cm >= min && cm <= max) ? []
      : [{ path: SIZE_FIELDS[axis][0], message: `must be between ${min} and ${max} for a ${kind.name}` }];
  });
  return sizes.length ? sizes : presetLayoutProblems(studioCtx, preset, registryOffersAll, decorCatalog);
}

/** The registry's own check of an own preset, before any business: every fitting is offered, so its layout is held only
 * to the fittings its base takes (presetLayoutDesign keeps to those). A business's offer is checked by its catalog
 * (catalog-checks.ts), which passes the business's `offersFitting` and offered materials; here a glass front takes its
 * decor from the platform's own list (`decorCatalog`, named as the value it is). */
const registryOffersAll: OffersFitting = () => true;

export const PIECE_PRESETS_COLLECTION = defineCollection<PiecePreset, 'piece-presets'>({
  key: 'piece-presets', label: 'Storage pieces',
  items: () => PIECE_PRESETS,
  idOf: preset => preset.id, labelOf: preset => preset.name,
  ownItem: { fields: OWN_PRESET_FIELDS, build: buildOwnPreset, check: (preset, studioCtx) => checkOwnPreset(studioCtx, preset) },
});

export const FURNITURE_KINDS_COLLECTION = defineCollection({
  key: 'furniture-kinds', label: 'Furniture kinds',
  items: () => FURNITURE,
  idOf: module => module.key, labelOf: module => module.label,
});

export const FURNITURE_CATEGORIES_COLLECTION = defineCollection({
  key: 'furniture-categories', label: 'Furniture categories',
  items: () => FURNITURE_CATEGORIES,
  idOf: category => category.id, labelOf: category => category.label,
  renamable: true,
});

export const ROOMS_COLLECTION = defineCollection({
  key: 'rooms', label: 'Rooms',
  items: () => ROOMS,
  idOf: room => room.key, labelOf: room => room.label,
  renamable: true,
});

declare module '../../catalogue/domain/collection-items' {
  interface CollectionItems {
    'piece-presets': PiecePreset;
    'furniture-kinds': ItemOf<typeof FURNITURE_KINDS_COLLECTION>;
    'furniture-categories': ItemOf<typeof FURNITURE_CATEGORIES_COLLECTION>;
    'rooms': ItemOf<typeof ROOMS_COLLECTION>;
  }
}
