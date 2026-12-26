import type { CollectionEntry } from '../../catalogue/domain/collection-registry';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { furnitureOffer, type FurnitureOffer } from '../../furniture/domain/furniture-offer';
import { setOffer, type SetOffer } from '../../spec/domain/sets/set-offer';
import type { RoomTemplate } from './rooms/room-templates';
import { FITTINGS, hasTrait } from '../../design/domain/wardrobe/fittings';
import type { SketchNode } from '../../design/domain/sketch/sketch';
import { FILL_KIND } from '../../furniture/domain/sketch/sketch-rules';
import { pieceRefusal } from '../../spec/domain/sets/set-requirements';

/** What a business offers to start from: its furniture, its ready-made sets, sketches and rooms. */
export interface ReadyMadeOffer extends FurnitureOffer, SetOffer {
  /** Whether the business offers a ready-made sketch (`sketch-templates`); which of them Sketch shows is
   * `offeredSketchTemplates` (sketch-catalog-offer.ts), which also asks for its kind, preset and fittings. */
  offersSketchTemplate(id: string): boolean;
  /** The ready-made rooms a person can open: offered (`room-templates`), their room type offered (`rooms`), and
   * everything in them offered. */
  readonly roomTemplates: readonly CollectionEntry<RoomTemplate>[];
  offersRoomTemplate(id: string): boolean;
}

const offers = new WeakMap<object, ReadyMadeOffer>();

/** Whether every fitting a drawn inside holds is offered. */
function offersInside(node: SketchNode, offer: FurnitureOffer): boolean {
  if ('axis' in node) return offersInside(node.a, offer) && offersInside(node.b, offer);
  if (node.fill === 'drawers' || node.fill === 'shelves') return offer.offersFitting(FILL_KIND[node.fill]);
  if (node.fill === 'rail') return FITTINGS.some(f => hasTrait(f.key, 'fixedRail') && offer.offersFitting(f.key));
  return !node.items?.some(item => !offer.offersFitting(item.k));
}

/** Whether everything a room is made of is offered: nothing in it is built as a fallback (B91). */
const offersContents = ({ sets = [], kitchen = [], storage = [], wardrobes = [] }: RoomTemplate['spec'], furniture: FurnitureOffer, ready: SetOffer) =>
  sets.every(placed => ready.offersSet(placed.set))
  && ![...kitchen.map(unit => ({ kitchen: unit })), ...storage.map(piece => ({ storage: piece })), ...wardrobes.map(wardrobe => ({ wardrobe }))]
    .some(piece => pieceRefusal(piece, furniture))
  && wardrobes.every(({ layout }) => !layout || offersInside(layout, furniture));

/** Read once per studio. */
export function readyMadeOffer(studioCtx: Pick<StudioContext, 'offered' | 'all'>): ReadyMadeOffer {
  const read = offers.get(studioCtx);
  if (read) return read;
  const furniture = furnitureOffer(studioCtx), sets = setOffer(studioCtx, furniture);
  const roomIds = new Set<string>(furniture.rooms.map(entry => entry.id)), sketchIds = new Set<string>(studioCtx.offered('sketch-templates').map(entry => entry.id));
  const roomTemplates = Object.freeze(studioCtx.offered('room-templates').filter(({ item }) => roomIds.has(item.room) && offersContents(item.spec, furniture, sets)));
  const roomTemplateIds = new Set(roomTemplates.map(entry => entry.id));
  const offer = Object.freeze({ ...furniture, ...sets, offersSketchTemplate: (id: string) => sketchIds.has(id),
    roomTemplates, offersRoomTemplate: (id: string) => roomTemplateIds.has(id) });
  offers.set(studioCtx, offer);
  return offer;
}
