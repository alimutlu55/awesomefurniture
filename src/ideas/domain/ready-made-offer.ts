import type { CollectionEntry } from '../../catalogue/domain/collection-registry';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { furnitureOffer, type FurnitureOffer } from '../../furniture/domain/furniture-offer';
import { WARDROBE_MODULE } from '../../furniture/domain/wardrobe/wardrobe-module';
import { setOffer, type SetOffer } from '../../spec/domain/sets/set-offer';
import type { RoomTemplate } from './rooms/room-templates';

/** What a business offers to start from: its furniture, its ready-made sets, sketches and rooms. */
export interface ReadyMadeOffer extends FurnitureOffer, SetOffer {
  /** Whether the business offers a ready-made sketch (`sketch-templates`); which of them Sketch shows is
   * `offeredSketchTemplates` (sketch-catalog-offer.ts), which also asks for its kind, preset and fittings. */
  offersSketchTemplate(id: string): boolean;
  /** The ready-made rooms a person can open: offered (`room-templates`), their room type offered (`rooms`), and every set
   * and piece in them offered. */
  readonly roomTemplates: readonly CollectionEntry<RoomTemplate>[];
  offersRoomTemplate(id: string): boolean;
}

const offers = new WeakMap<object, ReadyMadeOffer>();

/** Read once per studio. */
export function readyMadeOffer(studioCtx: Pick<StudioContext, 'offered' | 'all'>): ReadyMadeOffer {
  const read = offers.get(studioCtx);
  if (read) return read;
  const furniture = furnitureOffer(studioCtx), sets = setOffer(studioCtx, furniture);
  const roomIds = new Set<string>(furniture.rooms.map(entry => entry.id)), sketchIds = new Set<string>(studioCtx.offered('sketch-templates').map(entry => entry.id));
  // A room is offered only where everything in it is: nothing in it is built as a fallback (B91).
  const roomTemplates = Object.freeze(studioCtx.offered('room-templates').filter(({ item }) => roomIds.has(item.room)
    && (item.spec.sets ?? []).every(placed => sets.offersSet(placed.set))
    && (item.spec.kitchen ?? []).every(u => furniture.offersKitchenPreset(u.unit))
    && (item.spec.storage ?? []).every(p => furniture.offersPreset(p.piece))
    && (!item.spec.wardrobes?.length || furniture.offersKind(WARDROBE_MODULE.key))));
  const roomTemplateIds = new Set(roomTemplates.map(entry => entry.id));
  const offer = Object.freeze({ ...furniture, ...sets, offersSketchTemplate: (id: string) => sketchIds.has(id),
    roomTemplates, offersRoomTemplate: (id: string) => roomTemplateIds.has(id) });
  offers.set(studioCtx, offer);
  return offer;
}
