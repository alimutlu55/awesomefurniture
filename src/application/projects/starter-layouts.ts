import { FITTINGS, hasTrait } from '../../domain/wardrobe/fittings';
import { FILL_KIND } from '../../domain/sketch/sketch-rules';
import type { RoomTemplateId } from '../../domain/rooms/room-templates';
import type { SketchNode } from '../../domain/sketch/sketch';
import { pieceRefusal, plannedRefused } from '../../domain/sets/set-requirements';
import type { SpecOffer } from '../spec/build-from-spec';
import { BUILT_IN_LAYOUTS } from './built-in-layouts';

type Offer = Pick<SpecOffer, 'roomTemplates' | 'furnitureSets' | 'offersFitting' | 'offersShape' | 'offersPreset' | 'offersKind' | 'offersKitchenPreset'>;

function permitted(node: SketchNode, offer: Offer): boolean {
  if ('axis' in node) return permitted(node.a, offer) && permitted(node.b, offer);
  if (node.fill === 'drawers' || node.fill === 'shelves') return offer.offersFitting(FILL_KIND[node.fill]);
  if (node.fill === 'rail') return FITTINGS.some(f => hasTrait(f.key, 'fixedRail') && offer.offersFitting(f.key));
  return !node.items?.some(item => !offer.offersFitting(item.k));
}

/** The gallery and room links share the board's editable layouts. The set catalog and
 * custom studio templates retain their own placements and business-specific labels. */
export function starterLayouts(offer: Offer, autoDesign: boolean) {
  const roomTemplates = offer.roomTemplates.flatMap(entry => {
    if (!Object.hasOwn(BUILT_IN_LAYOUTS, entry.id)) return [entry];
    const spec = BUILT_IN_LAYOUTS[entry.id as RoomTemplateId];
    if (spec.kitchen?.some(kitchen => pieceRefusal({ kitchen }, offer))) return [];
    if (spec.wardrobes?.some(wardrobe => pieceRefusal({ wardrobe }, offer)
      || (wardrobe.layout && !permitted(wardrobe.layout, offer)))) return [];
    return [{ ...entry, item: { ...entry.item, spec } }];
  });
  const refused = plannedRefused({ furnitureSets: offer.furnitureSets, roomTemplates }, autoDesign);
  return roomTemplates.filter(entry => !refused('room', entry.id));
}
