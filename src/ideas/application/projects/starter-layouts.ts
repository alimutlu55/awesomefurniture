import type { CollectionEntry } from '../../../catalogue/domain/collection-registry';
import type { RoomTemplate } from '../../domain/rooms/room-templates';
import { roomIsPlanned } from '../../../spec/domain/sets/set-requirements';
import { createStudio, type BuiltInStudioId } from '../../../design/domain/studio/studio-templates';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import { readyMadeOffer } from '../../domain/ready-made-offer';

/** A ready-made room as a studio opens it, under the name the studio gives it. */
export type StarterLayout = CollectionEntry<RoomTemplate>;

/** A room's size from wall to wall, cm: its spec's, or that of the built-in room it stands in. */
export function roomSize({ width, depth, template }: NonNullable<RoomTemplate['spec']['room']>) {
  if (width && depth || !template) return { width, depth };
  const { corners, walls } = createStudio(template as BuiltInStudioId), across = (axis: 'x' | 'z') => Math.max(...corners.map(c => c[axis])) - Math.min(...corners.map(c => c[axis])) - walls[0]!.thickness;
  return { width: across('x'), depth: across('z') };
}

/** The ready-made rooms a studio opens: the gallery's, a room link's and the ones an assistant starts from. All that it
 * offers, but for those Auto design would plan where that is off. */
export function starterLayouts(offer: SpecOffer, autoDesign: boolean): readonly StarterLayout[] {
  const setOf = (id: string) => offer.furnitureSets.find(entry => entry.id === id)?.item;
  return readyMadeOffer(offer.studioCtx).roomTemplates.filter(({ item }) => autoDesign || !roomIsPlanned(item.spec, setOf));
}
