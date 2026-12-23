import { FITTINGS, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { FILL_KIND } from '../../../furniture/domain/sketch/sketch-rules';
import type { CollectionEntry } from '../../../catalogue/domain/collection-registry';
import { hasOwnNumbers } from '../../../furniture/domain/catalog/own-numbers';
import type { RoomTemplate, RoomTemplateId } from '../../domain/rooms/room-templates';
import type { SketchNode } from '../../../design/domain/sketch/sketch';
import { pieceRefusal, roomIsPlanned } from '../../../spec/domain/sets/set-requirements';
import { createStudio, type BuiltInStudioId } from '../../../design/domain/studio/studio-templates';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import { readyMadeOffer } from '../../domain/ready-made-offer';
import { buildRoom } from '../../../spec/application/build-spec-plan';
import { setEntries } from '../../../spec/application/build-spec-sets';
import { BUILT_IN_LAYOUTS } from './built-in-layouts';

type RoomSpec = RoomTemplate['spec'];

function permitted(node: SketchNode, offer: SpecOffer): boolean {
  if ('axis' in node) return permitted(node.a, offer) && permitted(node.b, offer);
  if (node.fill === 'drawers' || node.fill === 'shelves') return offer.offersFitting(FILL_KIND[node.fill]);
  if (node.fill === 'rail') return FITTINGS.some(f => hasTrait(f.key, 'fixedRail') && offer.offersFitting(f.key));
  return !node.items?.some(item => !offer.offersFitting(item.k));
}

/** Whether a studio offers everything the gallery's layout of a room is made of. */
const offersLayout = (spec: RoomSpec, offer: SpecOffer) => !spec.kitchen?.some(kitchen => pieceRefusal({ kitchen }, offer))
  && !spec.wardrobes?.some(wardrobe => pieceRefusal({ wardrobe }, offer) || (wardrobe.layout && !permitted(wardrobe.layout, offer)));

/** Whether a room's sets go on their walls at the sizes this studio makes them. */
function setsFit(spec: RoomSpec, offer: SpecOffer): boolean {
  const studio = spec.room && buildRoom(offer, { ...spec, name: '' }, []);
  return !!studio && !('problems' in setEntries({ wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio }, spec, offer));
}

/** A ready-made room as a studio opens it: `item.spec` is what it is built from. */
export interface StarterLayout extends CollectionEntry<RoomTemplate> {
  /** What it is built from where that is refused all the same. */
  readonly otherwise?: RoomSpec | undefined;
}

/** What a ready-made room is built from, in the order to try. */
export const roomSpecs = ({ label, item, otherwise }: Pick<StarterLayout, 'label' | 'otherwise'> & { readonly item: { readonly spec: RoomSpec } }): (RoomSpec & { name: string })[] =>
  [item.spec, ...(otherwise ? [otherwise] : [])].map(spec => ({ ...spec, name: label }));

/** A room's size from wall to wall, cm: its spec's, or that of the built-in room it stands in. */
export function roomSize({ width, depth, template }: NonNullable<RoomSpec['room']>) {
  if (width && depth || !template) return { width, depth };
  const { corners, walls } = createStudio(template as BuiltInStudioId), across = (axis: 'x' | 'z') => Math.max(...corners.map(c => c[axis])) - Math.min(...corners.map(c => c[axis])) - walls[0]!.thickness;
  return { width: across('x'), depth: across('z') };
}

/**
 * The ready-made rooms a studio opens: the gallery's, a room link's and the ones an assistant starts from. A room is kept
 * two ways: the gallery's layout, drawn at fixed sizes with the registries' numbers, and its sets, which take the sizes a
 * studio makes. Which one opens is settled here, before the room is built, so the size it is listed with is the size it
 * has: the layout as drawn, or, in a studio with numbers of its own (hasOwnNumbers) or without something the layout is
 * made of, the room by its sets. A studio's own rooms are what it wrote.
 */
export function starterLayouts(offer: SpecOffer, autoDesign: boolean, rooms = readyMadeOffer(offer.studioCtx).roomTemplates): StarterLayout[] {
  const setOf = (id: string) => offer.furnitureSets.find(entry => entry.id === id)?.item;
  const opens = (spec: RoomSpec) => autoDesign || !roomIsPlanned(spec, setOf);
  return rooms.flatMap((entry): StarterLayout[] => {
    const sets = entry.item.spec, drawn = Object.hasOwn(BUILT_IN_LAYOUTS, entry.id) ? BUILT_IN_LAYOUTS[entry.id as RoomTemplateId] : undefined;
    if (!drawn) return opens(sets) ? [entry] : [];
    const layout = offersLayout(drawn, offer) && opens(drawn) ? drawn : undefined;
    if (layout && !hasOwnNumbers(offer.studioCtx)) return [{ ...entry, item: { ...entry.item, spec: layout }, otherwise: opens(sets) ? sets : undefined }];
    const [spec, otherwise] = opens(sets) && setsFit(sets, offer) ? [sets, layout] : [layout];
    return spec ? [{ ...entry, item: { ...entry.item, spec }, otherwise }] : [];
  });
}
