import type { FurnitureOffer } from '../furniture/furniture-offer';
import { roomIsPlanned, setIsPlanned } from '../sets/set-requirements';

export const STARTER_WARDROBE_WIDTH = { min: 140, max: 320, step: 5, initial: 240 } as const;
export const STARTER_WARDROBE_SHAPES = ['regular', 'alcove', 'under-stairs'] as const;

export type StarterDesign =
  | { kind: 'wardrobe'; width: number; shape: typeof STARTER_WARDROBE_SHAPES[number] }
  | { kind: 'kitchen' }
  /** A storage piece the business offers: a chest of drawers, a sideboard, a TV unit, a shoe cabinet, or its own. */
  | { kind: 'piece'; preset: string }
  /** A furniture set the business offers (a whole kitchen, a laundry wall...), placed in the starting room. */
  | { kind: 'set'; set: string }
  /** A ready-made room the business offers: the room with its furniture sets in it. */
  | { kind: 'room'; room: string };

/** The starter a link asks for, or null. A kind, shape, storage preset (its own ones included, B63), furniture set or room
 * the business does not offer (B24) is refused, and the session opens as if the link had no starter. `link`: whether the
 * feature that owns a link (`set`, `room`) is on; a set or room link is refused when it is off. `autoDesign`: whether the
 * business has Auto design on; where it is off, a set or room it would plan is refused (`setIsPlanned`). */
export function starterDesignFromUrl(
  url: URL, offer: Pick<FurnitureOffer, 'offersKind' | 'offersShape' | 'offersPreset' | 'offersSet' | 'offersRoomTemplate' | 'furnitureSets' | 'roomTemplates'>,
  link: (key: 'set' | 'room') => boolean = () => true, autoDesign = true,
): StarterDesign | null {
  const starter = requestedStarter(url);
  if (!starter) return starter;
  if (starter.kind === 'piece') return offer.offersPreset(starter.preset) ? starter : null;
  const setOf = (id: string) => offer.furnitureSets.find(entry => entry.id === id)?.item;
  if (starter.kind === 'set') {
    const set = setOf(starter.set);
    return link('set') && offer.offersSet(starter.set) && set && (autoDesign || !setIsPlanned(set)) ? starter : null;
  }
  if (starter.kind === 'room') {
    const room = offer.roomTemplates.find(entry => entry.id === starter.room)?.item;
    return link('room') && offer.offersRoomTemplate(starter.room) && room && (autoDesign || !roomIsPlanned(room.spec, setOf)) ? starter : null;
  }
  if (!offer.offersKind(starter.kind)) return null;
  return starter.kind === 'wardrobe' && !offer.offersShape(starter.shape) ? null : starter;
}

function requestedStarter(url: URL): StarterDesign | null {
  const { searchParams: params, hash } = url;
  if (/(?:^#|&)(?:design|spec)=/.test(hash) || params.has('session') || params.has('project') || params.has('view')) return null;
  if (params.get('starter') === 'kitchen') return { kind: 'kitchen' };
  const preset = params.get('preset');
  // The offer decides the preset (`offersPreset`), a business's own included.
  if (params.get('starter') === 'piece') return preset ? { kind: 'piece', preset } : null;
  const set = params.get('set'), room = params.get('room');
  if (params.get('starter') === 'set') return set ? { kind: 'set', set } : null;
  if (params.get('starter') === 'room') return room ? { kind: 'room', room } : null;
  if (params.get('starter') !== 'wardrobe') return null;
  const width = Number(params.get('width'));
  const { min, max, step } = STARTER_WARDROBE_WIDTH;
  const shape = STARTER_WARDROBE_SHAPES.find(id => id === params.get('shape'));
  return shape && width >= min && width <= max && (width - min) % step === 0 ? { kind: 'wardrobe', width, shape } : null;
}

export function starterDesignHref(lang: string, starter: StarterDesign) {
  const params = new URLSearchParams({ lang, starter: starter.kind });
  if (starter.kind === 'wardrobe') {
    params.set('width', String(starter.width));
    params.set('shape', starter.shape);
  }
  if (starter.kind === 'piece') params.set('preset', starter.preset);
  if (starter.kind === 'set') params.set('set', starter.set);
  if (starter.kind === 'room') params.set('room', starter.room);
  return '/editor/?' + params;
}
