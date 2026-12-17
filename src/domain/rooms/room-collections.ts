import { defineCollection } from '../catalog/collection-registry';
import { ROOM_TEMPLATES, type RoomTemplate } from './room-templates';

/** The ready-made rooms a business offers. One is shown only where its room type, and every set and piece in it, is
 * offered too (`furnitureOffer`). Renamable: a business names them its way. */
export const ROOM_TEMPLATES_COLLECTION = defineCollection<RoomTemplate, 'room-templates'>({
  key: 'room-templates', label: 'Ready-made rooms',
  items: () => ROOM_TEMPLATES,
  idOf: template => template.id, labelOf: template => template.name,
  renamable: true,
});
