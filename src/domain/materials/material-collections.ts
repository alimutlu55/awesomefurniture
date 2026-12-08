import { defineCollection, everyKind, type CollectionSlot } from '../catalog/collection-registry';
import { HANDLE_FINISH_CATALOG } from '../hardware/handles-hardware';
import { decorCatalog, type TargetZone } from './decor-catalog';
import type { BoardDecorSKU } from './decor-types';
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
  assign: (design, id) => resolveMaterials(design)[materialZoneFields[zone]] === id
    ? design : withOwnBoardFinish(design, zone, id) ?? design,
});

export const MATERIALS = defineCollection({
  key: 'materials', label: 'Materials',
  items: () => decorCatalog,
  idOf: decor => decor.id, labelOf: decor => decor.name,
  pictureOf: decor => decor.pbr.swatchUrl ? { image: decor.pbr.swatchUrl } : { colour: decor.pbr.baseHex },
  slots: zones.map(zoneSlot),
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
