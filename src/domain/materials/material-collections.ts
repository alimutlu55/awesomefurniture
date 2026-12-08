import { defineCollection, everyKind, type CollectionSlot } from '../catalog/collection-registry';
import type { FieldDescriptor } from '../construction/field-descriptors';
import { HANDLE_FINISH_CATALOG } from '../hardware/handles-hardware';
import { decorCatalog, type TargetZone } from './decor-catalog';
import { CATEGORY_PHYSICS } from './decor-factory';
import { CONSTRUCTIONS, MATERIAL_FAMILIES, type BoardConstruction, type BoardDecorSKU, type DecorCategory } from './decor-types';
import { ACCESSORY_FINISH_CATALOG, boardFinishGroups, materialZoneFields, resolveMaterials, withAccessoryFinish, withHandleFinish, withOwnBoardFinish } from './configured-materials';

/** The materials a business could offer: board decors, with their stocks. One slot per zone of a piece (carcass, fronts, worktop...). */
const zones = Object.keys(materialZoneFields) as TargetZone[];
const zoneSlot = (zone: TargetZone): CollectionSlot<BoardDecorSKU> => ({
  key: zone, label: zone[0]!.toUpperCase() + zone.slice(1),
  // Which zones a kind has is the board finish groups' answer (a worktop and backsplash only for kitchens).
  kinds: kind => boardFinishGroups({ product: kind }).some(group => group.id === zone),
  accepts: decor => decor.allowedZones.includes(zone),
  // Absent where the zone follows another (backing, drawers and backsplash follow the carcass).
  platformDefault: design => resolveMaterials(design)[materialZoneFields[zone]],
  assign: (design, id, item) => resolveMaterials(design)[materialZoneFields[zone]] === id
    ? design : withOwnBoardFinish(design, zone, id, item) ?? design,
});

const CATEGORY_OPTIONS = (Object.entries(MATERIAL_FAMILIES) as [DecorCategory, string][]).map(([value, label]) => ({ value, label }));
const ZONE_OPTIONS = zones.map(zone => ({ value: zone, label: zone[0]!.toUpperCase() + zone.slice(1) }));

const OWN_MATERIAL_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 60 },
  { kind: 'code', key: 'code', label: 'Code', maxLength: 40 },
  { kind: 'text', key: 'supplier', label: 'Supplier', maxLength: 60 },
  { kind: 'text', key: 'surface', label: 'Surface', maxLength: 20, optional: true },
  { kind: 'choice', key: 'category', label: 'Category', from: { options: CATEGORY_OPTIONS } },
  { kind: 'choice', key: 'construction', label: 'Construction', from: { options: CONSTRUCTIONS } },
  { kind: 'choice', key: 'zones', label: 'Zones', multiple: true, from: { options: ZONE_OPTIONS } },
  { kind: 'number', key: 'thicknessMm', label: 'Thickness', unit: 'mm', min: 3, max: 60, step: 1 },
  { kind: 'number', key: 'edgeBandMm', label: 'Edge band thickness', unit: 'mm', min: 0, max: 3, step: 0.5 },
  { kind: 'choice', key: 'edgeBandMatching', label: 'Edge band match', from: { options: [
    { value: 'matching', label: 'Matching' }, { value: 'contrasting', label: 'Contrasting' },
  ] } },
  { kind: 'text', key: 'edgeBanding', label: 'Edge banding', maxLength: 120 },
  { kind: 'choice', key: 'grain', label: 'Grain direction', from: { options: [
    { value: 'vertical', label: 'Vertical' }, { value: 'horizontal', label: 'Horizontal' }, { value: 'none', label: 'None' },
  ] } },
  { kind: 'colour', key: 'colour', label: 'Colour' },
  { kind: 'asset', key: 'texture', label: 'Texture', optional: true },
  { kind: 'asset', key: 'swatch', label: 'Swatch', optional: true },
  { kind: 'text', key: 'description', label: 'Description', maxLength: 200 },
];

export const MATERIALS = defineCollection({
  key: 'materials', label: 'Materials',
  items: () => decorCatalog,
  idOf: decor => decor.id, labelOf: decor => decor.name,
  pictureOf: decor => decor.pbr.swatchUrl ? { image: decor.pbr.swatchUrl } : { colour: decor.pbr.baseHex },
  slots: zones.map(zoneSlot),
  ownItem: {
    fields: OWN_MATERIAL_FIELDS,
    build(values, id, { asset }) {
      const category = values['category'] as DecorCategory;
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

export const HANDLE_FINISHES_COLLECTION = defineCollection({
  key: 'handle-finishes', label: 'Handle finishes',
  items: () => HANDLE_FINISH_CATALOG,
  idOf: finish => finish.key, labelOf: finish => finish.name, pictureOf: finish => ({ colour: finish.colour }),
  slots: [{ key: 'handles', label: 'Handles', kinds: everyKind, platformDefault: design => resolveMaterials(design).handleFinish,
    assign: (design, id) => resolveMaterials(design).handleFinish === id ? design : withHandleFinish(design, id) ?? design }],
});

export const ACCESSORY_FINISHES_COLLECTION = defineCollection({
  key: 'accessory-finishes', label: 'Accessory finishes',
  items: () => ACCESSORY_FINISH_CATALOG,
  idOf: finish => finish.key, labelOf: finish => finish.name, pictureOf: finish => ({ colour: finish.colour }),
  slots: [{ key: 'accessories', label: 'Rails and brackets', kinds: everyKind, platformDefault: design => resolveMaterials(design).internalAccessoryFinish,
    assign: (design, id) => resolveMaterials(design).internalAccessoryFinish === id ? design : withAccessoryFinish(design, id) ?? design }],
});
