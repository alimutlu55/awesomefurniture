import type { CollectionEntry } from '../../../catalogue/domain/collection-registry';
import type { RoomTemplate } from '../../domain/rooms/room-templates';
import { roomIsPlanned } from '../../../spec/domain/sets/set-requirements';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import { readyMadeOffer } from '../../domain/ready-made-offer';

/** A ready-made room as a studio opens it, under the name the studio gives it. */
export type StarterLayout = CollectionEntry<RoomTemplate>;

/** The ready-made rooms a studio opens: the gallery's, a room link's and the ones an assistant starts from. All that it
 * offers, but for those Auto design would plan where that is off. */
export function starterLayouts(offer: SpecOffer, autoDesign: boolean): readonly StarterLayout[] {
  const setOf = (id: string) => offer.furnitureSets.find(entry => entry.id === id)?.item;
  return readyMadeOffer(offer.studioCtx).roomTemplates.filter(({ item }) => autoDesign || !roomIsPlanned(item.spec, setOf));
}
