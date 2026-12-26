import type { ReadyMadeOffer } from '../ready-made-offer';

export const STARTER_WARDROBE_WIDTH = { min: 140, max: 320, step: 5, initial: 240 } as const;
export const STARTER_WARDROBE_SHAPES = ['regular', 'alcove', 'under-stairs'] as const;
export type StarterWardrobeShape = typeof STARTER_WARDROBE_SHAPES[number];

export type StarterDesign =
  | { kind: 'wardrobe'; width: number; shape: StarterWardrobeShape }
  | { kind: 'kitchen' }
  /** A storage piece the business offers: a chest of drawers, a sideboard, a TV unit, a shoe cabinet, or its own. */
  | { kind: 'piece'; preset: string }
  /** A furniture set the business offers (a whole kitchen, a laundry wall...), placed in the starting room. */
  | { kind: 'set'; set: string }
  /** A ready-made room the business offers: the room with its furniture in it. */
  | { kind: 'room'; room: string };

/** The starter a link asks for, or null. A kind, shape, storage preset (its own ones included, B63), furniture set or room
 * the business does not offer (B24) is refused, and the session opens as if the link had no starter. `link`: whether the
 * feature that owns a link (`set`, `room`) is on; a set or room link is refused when it is off. `refused`: a set or room the
 * editor will not open (one Auto design would plan where it is off: `plannedRefused`, set-requirements.ts); passed in, so
 * a page that only reads links (the marketing site) loads no registry for it. */
export function starterDesignFromUrl(
  url: URL, offer: Pick<ReadyMadeOffer, 'offersKind' | 'offersShape' | 'offersPreset' | 'offersSet' | 'offersRoomTemplate'>,
  link: (key: 'set' | 'room') => boolean = () => true, refused: (kind: 'set' | 'room', id: string) => boolean = () => false,
): StarterDesign | null {
  const starter = requestedStarter(url);
  if (!starter) return starter;
  if (starter.kind === 'piece') return offer.offersPreset(starter.preset) ? starter : null;
  if (starter.kind === 'set') return link('set') && offer.offersSet(starter.set) && !refused('set', starter.set) ? starter : null;
  if (starter.kind === 'room') return link('room') && offer.offersRoomTemplate(starter.room) && !refused('room', starter.room) ? starter : null;
  if (!offer.offersKind(starter.kind)) return null;
  return starter.kind === 'wardrobe' && !offer.offersShape(starter.shape) ? null : starter;
}

/** The category of Add furniture that opens beside a starter's piece: a kitchen goes on with its next cabinet. None: the piece
 * is what is worked on first. */
export const starterCategory = (starter: StarterDesign) => starter.kind === 'kitchen' ? 'kitchen' : undefined;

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
