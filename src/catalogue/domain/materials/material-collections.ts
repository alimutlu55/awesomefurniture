import { ownProductItem } from '../hardware/hardware-collections';
import { type HandleDef, handleFromVariant, HANDLES, resolveHandle, variantFromHandle } from '../wardrobe/handles';
import type { TargetZone } from '../../../design/domain/wardrobe/material-choices';
import type { ItemOf } from '../collection-items';
import { defineCollection, everyKind, type CollectionSlot, type OwnItemExpansion } from '../collection-registry';
import type { FieldDescriptor, ListFieldDescriptor, NumberFieldDescriptor } from '../construction/field-descriptors';
import { FINISH_SHEENS, HANDLE_ENTRY, HANDLE_FINISH_CATALOG, type HandleFinishDef, type MetalFinishDef } from '../hardware/handles-hardware';
import { decorCatalog } from './decor-catalog';
import { CATEGORY_PHYSICS } from './decor-factory';
import {
  CONSTRUCTIONS, MATERIAL_FAMILIES, PLATFORM_MATERIAL_FAMILIES, isPlatformFamily, type BoardConstruction, type BoardDecorSKU, type DecorCategory, type MaterialFamily,
} from './decor-types';
import { ACCESSORY_FINISH_CATALOG, boardFinishZones, materialZoneFields, resolveMaterials, withAccessoryFinish, withDefaultBoardFinish, withHandle, withHandleFinish } from './configured-materials';

import type { StudioContext } from '../studio-context';

/** The materials a business could offer: board decors, with their stocks. One slot per zone of a piece (carcass, fronts, worktop...). */
const zones = Object.keys(materialZoneFields) as TargetZone[];
const zoneSlot = (zone: TargetZone): CollectionSlot<BoardDecorSKU> => ({
  key: zone, label: zone[0]!.toUpperCase() + zone.slice(1),
  // Which zones a kind has is the board finish zones' answer (a worktop and backsplash only for kitchens).
  kinds: kind => boardFinishZones({ product: kind }).includes(zone),
  accepts: decor => decor.allowedZones.includes(zone),
  // Absent where the zone follows another (backing, drawers and backsplash follow the carcass).
  platformDefault: (design) => resolveMaterials(design)[materialZoneFields[zone]],
  assign: (design, id, studioCtx, item) => resolveMaterials(design)[materialZoneFields[zone]] === id
    ? design : withDefaultBoardFinish(studioCtx, design, zone, id, item) ?? design,
});

const CATEGORY_OPTIONS = (Object.entries(MATERIAL_FAMILIES) as [DecorCategory, string][]).map(([value, label]) => ({ value, label }));
const ZONE_OPTIONS = zones.map(zone => ({ value: zone, label: zone[0]!.toUpperCase() + zone.slice(1) }));

const ZONES_FIELD: FieldDescriptor = { kind: 'choice', key: 'zones', label: 'Zones', multiple: true, from: { options: ZONE_OPTIONS } };
const THICKNESS_FIELD: NumberFieldDescriptor = { kind: 'number', key: 'thicknessMm', label: 'Thickness', unit: 'mm', min: 3, max: 60, step: 1 };
const EDGE_BAND_FIELD: NumberFieldDescriptor = { kind: 'number', key: 'edgeBandMm', label: 'Edge band thickness', unit: 'mm', min: 0, max: 3, step: 0.5 };
const NAME_FIELD: FieldDescriptor = { kind: 'text', key: 'name', label: 'Name', maxLength: 60 };
const EDGE_BANDING_FIELD: FieldDescriptor = { kind: 'text', key: 'edgeBanding', label: 'Edge banding', maxLength: 120 };
const DESCRIPTION_FIELD: FieldDescriptor = { kind: 'text', key: 'description', label: 'Description', maxLength: 200 };

/**
 * Every thickness a business stocks of one material (B84): a row per stock, its thickness on the platform's limits and
 * named once, and where a stock differs from the material its own id, name, description, zones and edge band.
 */
const THICKNESSES_FIELD: ListFieldDescriptor = {
  kind: 'list', key: 'thicknesses', label: 'Thicknesses', optional: true, unique: 'thicknessMm',
  help: 'Every thickness you stock of this material, instead of one thickness. Each becomes a stock with the id <id>-<thickness> unless you give it one.',
  fields: [
    // The stock's own id; the registry checks every stock's id, given or derived, as any own item's (OWN_ID_FIELD).
    { kind: 'code', key: 'id', label: 'Id', maxLength: 40, optional: true }, THICKNESS_FIELD, { ...NAME_FIELD, optional: true }, { ...DESCRIPTION_FIELD, optional: true },
    { ...ZONES_FIELD, optional: true }, { ...EDGE_BAND_FIELD, optional: true }, { ...EDGE_BANDING_FIELD, optional: true },
  ],
};

/** One stock per row of `thicknesses`, the row's values over the material's; an entry with one `thicknessMm` is one stock. */
function expandThicknesses(values: Readonly<Record<string, unknown>>): OwnItemExpansion {
  const { thicknesses, ...material } = values;
  if (thicknesses === undefined) {
    return values['thicknessMm'] === undefined
      ? { ok: false, problems: [{ path: 'thicknessMm', message: 'is required: give thicknessMm, or thicknesses for several stocks' }] }
      : { ok: true, parts: [{ id: values['id'], values }] };
  }
  if (values['thicknessMm'] !== undefined) return { ok: false, problems: [{ path: 'thicknesses', message: 'give thicknessMm or thicknesses, not both' }] };
  const parts = (thicknesses as readonly Readonly<Record<string, unknown>>[]).map(({ id, ...stock }, index) => ({
    id: id ?? `${String(values['id'])}-${String(stock['thicknessMm'])}`,
    values: { ...material, ...stock },
    path: `thicknesses[${index}]`,
  }));
  return { ok: true, parts };
}

const OWN_MATERIAL_FIELDS: readonly FieldDescriptor[] = [
  NAME_FIELD,
  { kind: 'code', key: 'code', label: 'Code', maxLength: 40 },
  { kind: 'text', key: 'supplier', label: 'Supplier', maxLength: 60 },
  { kind: 'text', key: 'surface', label: 'Surface', maxLength: 20, optional: true },
  // A platform family or the business's own (B82): the material is made as the family's `basedOn`.
  { kind: 'choice', key: 'category', label: 'Category', from: { collection: 'material-families' } },
  { kind: 'choice', key: 'construction', label: 'Construction', from: { options: CONSTRUCTIONS } },
  ZONES_FIELD,
  // One thickness, or several stocks in `thicknesses` (B84): `expandThicknesses` asks for exactly one of the two.
  { ...THICKNESS_FIELD, optional: true },
  THICKNESSES_FIELD,
  EDGE_BAND_FIELD,
  { kind: 'choice', key: 'edgeBandMatching', label: 'Edge band match', from: { options: [
    { value: 'matching', label: 'Matching' }, { value: 'contrasting', label: 'Contrasting' },
  ] } },
  EDGE_BANDING_FIELD,
  { kind: 'choice', key: 'grain', label: 'Grain direction', from: { options: [
    { value: 'vertical', label: 'Vertical' }, { value: 'horizontal', label: 'Horizontal' }, { value: 'none', label: 'None' },
  ] } },
  { kind: 'colour', key: 'colour', label: 'Colour' },
  { kind: 'asset', key: 'texture', label: 'Texture', optional: true },
  { kind: 'asset', key: 'swatch', label: 'Swatch', optional: true },
  DESCRIPTION_FIELD,
];

export const MATERIALS = defineCollection({
  key: 'materials', label: 'Materials',
  items: () => decorCatalog,
  idOf: decor => decor.id, labelOf: decor => decor.name,
  pictureOf: decor => decor.pbr.swatchUrl ? { image: decor.pbr.swatchUrl } : { colour: decor.pbr.baseHex },
  slots: zones.map(zoneSlot),
  ownItem: {
    fields: OWN_MATERIAL_FIELDS,
    expand: expandThicknesses,
    build(values, id, { asset, item }) {
      // The family it was entered in: an own family is made as the platform family it is based on (B82). In the shape
      // check no family is resolved: a platform family is itself, an own one builds as a plain matte (thrown away).
      const familyId = values['category'] as string;
      const family = item('material-families', familyId) as MaterialFamily | undefined;
      const category: DecorCategory = family?.basedOn ?? (isPlatformFamily(familyId) ? familyId : 'unicolor_matte');
      const texture = values['texture'] as string | undefined;
      const swatch = values['swatch'] as string | undefined;
      const pbr: BoardDecorSKU['pbr'] = {
        ...CATEGORY_PHYSICS[category],
        baseHex: values['colour'] as string,
        ...(texture ? { textureUrl: asset(texture) } : {}),
        ...(swatch ? { swatchUrl: asset(swatch) } : {}),
      };
      return {
        id,
        manufacturer: values['supplier'] as string,
        code: values['code'] as string,
        surfaceStructure: (values['surface'] as string | undefined) ?? '',
        name: values['name'] as string,
        category,
        ...(isPlatformFamily(familyId) ? {} : { family: familyId }),
        allowedZones: [...(values['zones'] as readonly TargetZone[])],
        thicknessMm: values['thicknessMm'] as number,
        edgeBand: {
          thicknessMm: values['edgeBandMm'] as number,
          matching: values['edgeBandMatching'] === 'matching',
        },
        edgeBandingSpec: values['edgeBanding'] as string,
        grainDirection: values['grain'] as BoardDecorSKU['grainDirection'],
        construction: values['construction'] as BoardConstruction,
        pbr,
        aiPromptDescriptor: values['description'] as string,
        sourceUrl: '',
      };
    },
    check(item) {
      if ((item.construction === 'glass' || item.construction === 'mirror') && item.allowedZones.some(z => z !== 'fronts')) {
        return [{ path: 'zones', message: 'glass and mirror materials are only allowed in fronts' }];
      }
      return [];
    },
  },
});

/**
 * The material families (B82): the platform's eight, and a business's own, each based on a platform family whose physics,
 * zones and glass behaviour its materials take. Read by an own material's category and an own front style's "Made in".
 */
export const MATERIAL_FAMILIES_COLLECTION = defineCollection({
  key: 'material-families', label: 'Material families',
  // Its items are only pointed at by id (an own material's family, an own front style's): nothing reads what it offers.
  offer: false,
  items: () => PLATFORM_MATERIAL_FAMILIES,
  idOf: family => family.id, labelOf: family => family.name,
  ownItem: {
    fields: [
      { kind: 'text', key: 'name', label: 'Name', maxLength: 40 },
      // A fixed platform list: the family chooses physics, which is code.
      { kind: 'choice', key: 'basedOn', label: 'Based on', help: 'The platform family its materials are made as: their look, zones and glass behaviour.',
        from: { options: CATEGORY_OPTIONS } },
    ],
    build: (values, id): MaterialFamily => ({ id, name: values['name'] as string, basedOn: values['basedOn'] as DecorCategory }),
  },
});

/**
 * The fields of a business's own metal finish (B82): its name, code, colour, how it takes light (a fixed platform list:
 * a rendering property) and optionally a picture for the picker.
 */
const OWN_FINISH_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 40 },
  { kind: 'code', key: 'code', label: 'Code', maxLength: 40 },
  { kind: 'colour', key: 'colour', label: 'Colour' },
  { kind: 'choice', key: 'sheen', label: 'Sheen', help: 'How the metal takes light in 3D.', from: { options: FINISH_SHEENS } },
  { kind: 'asset', key: 'swatch', label: 'Swatch', optional: true },
];
const optionalValue = <K extends string>(key: K, value: unknown) => value === undefined ? {} : { [key]: value } as Record<K, string>;
const buildFinish = (values: Readonly<Record<string, unknown>>, id: string, asset: (ref: string) => string): MetalFinishDef => ({
  key: id, name: values['name'] as string, code: values['code'] as string, colour: values['colour'] as string,
  sheen: values['sheen'] as MetalFinishDef['sheen'],
  ...optionalValue('swatch', values['swatch'] === undefined ? undefined : asset(values['swatch'] as string)),
});
const finishPicture = (finish: MetalFinishDef) => finish.swatch ? { image: finish.swatch } : { colour: finish.colour };

export const HANDLE_FINISHES_COLLECTION = defineCollection({
  key: 'handle-finishes', label: 'Handle finishes',
  items: () => HANDLE_FINISH_CATALOG,
  idOf: finish => finish.key, labelOf: finish => finish.name, pictureOf: finishPicture,
  // An own finish is always a colour: push to open stays the platform's (PUSH_TO_OPEN).
  ownItem: {
    fields: [...OWN_FINISH_FIELDS, { kind: 'colour', key: 'frameColour', label: 'Sliding frame colour', optional: true,
      help: 'The aluminium frame of a sliding leaf with this finish; absent: black.' }],
    build: (values, id, { asset }): HandleFinishDef => ({ ...buildFinish(values, id, asset), ...optionalValue('frameColour', values['frameColour']) }),
  },
  slots: [{ key: 'handles', label: 'Handles', kinds: everyKind, platformDefault: (design) => resolveMaterials(design).handleFinish,
    assign: (design, id, studioCtx: StudioContext) => resolveMaterials(design).handleFinish === id ? design : withHandleFinish(studioCtx, design, id) ?? design }],
});

export const ACCESSORY_FINISHES_COLLECTION = defineCollection({
  key: 'accessory-finishes', label: 'Accessory finishes',
  items: () => ACCESSORY_FINISH_CATALOG,
  idOf: finish => finish.key, labelOf: finish => finish.name, pictureOf: finishPicture,
  ownItem: { fields: OWN_FINISH_FIELDS, build: (values, id, { asset }) => buildFinish(values, id, asset) },
  slots: [{ key: 'accessories', label: 'Rails and brackets', kinds: everyKind, platformDefault: (design) => resolveMaterials(design).internalAccessoryFinish,
    assign: (design, id, studioCtx: StudioContext) => resolveMaterials(design).internalAccessoryFinish === id ? design : withAccessoryFinish(studioCtx, design, id) ?? design }],
});

export const HANDLES_COLLECTION = defineCollection<HandleDef, 'handles'>({
  key: 'handles', label: 'Handles',
  items: () => HANDLES,
  idOf: handle => handle.key, labelOf: handle => handle.name,
  pictureOf: handle => handle.picture ? { image: handle.picture } : undefined,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: (design, studioCtx) => resolveHandle(studioCtx, resolveMaterials(design)).kind.key,
    assign: (design, id, studioCtx: StudioContext) => resolveHandle(studioCtx, resolveMaterials(design)).kind.key === id ? design : withHandle(studioCtx, design, id) ?? design }],
  ownItem: ownProductItem(HANDLE_ENTRY, handleFromVariant, variantFromHandle),
});

declare module '../collection-items' {
  interface CollectionItems {
    'materials': ItemOf<typeof MATERIALS>;
    'material-families': ItemOf<typeof MATERIAL_FAMILIES_COLLECTION>;
    'handles': HandleDef;
    'handle-finishes': ItemOf<typeof HANDLE_FINISHES_COLLECTION>;
    'accessory-finishes': ItemOf<typeof ACCESSORY_FINISHES_COLLECTION>;
  }
}
