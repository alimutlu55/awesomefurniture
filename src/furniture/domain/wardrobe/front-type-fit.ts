import type { FrontTypeKey } from '../../../design/domain/wardrobe/front-settings';
import { hardware } from '../../../catalogue/domain/hardware/hardware-registry';
import { FRONT_TYPES, FRONT_TYPE_KEYS, frontHangsOn } from './front-types';

/**
 * Which type of front hung on the carcass an opening's door can be (C4): a hinged door, a lift-up flap, a drop-down door or
 * a fixed panel, on every kind of piece. Whether one fits is the hardware that would hang it, read from the registry's rules
 * (the largest leaf it carries, the shallowest carcass it goes in), never the kind of furniture: a wardrobe's top box takes
 * a lift-up front, a kitchen unit's tall opening does not. A sliding door runs across the whole piece (sliding-doors.ts),
 * so it is not a type an opening's door takes.
 */
export const HUNG_FRONT_TYPES: readonly FrontTypeKey[] = FRONT_TYPE_KEYS.filter(k => FRONT_TYPES[k].family === 'hung' && FRONT_TYPES[k].opens !== 'slide');

/** The opening a door closes, centimetres; and the piece's depth. */
export interface FrontPlace { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }

const cm = (mm: number) => Math.round(mm) / 10;

/** Why a door over `place` cannot be of `type` on a piece `depth` deep, or null when it can. A hinged door splits into as
 * many leaves as it needs, so only its height binds it. A pane of glass or mirror clamped at its edge (`glass`) takes only
 * hardware that bores nothing in it or has a clamped variant: the entry's glass exclusion says so (a hinge has its clamp
 * hinge, a lift fitting none). */
export function frontTypeRefusal(type: FrontTypeKey, place: FrontPlace, depth: number, glass = false): string | null {
  const def = FRONT_TYPES[type];
  if (def.family !== 'hung' || def.opens === 'slide') return `${def.name}: not a front an opening hangs`;
  const key = frontHangsOn(type, false);
  if (!key) return `${def.name}: nothing in the hardware list hangs one on the carcass (an appliance carries its own)`;
  const entry = hardware(key), rules = entry?.rules;
  if (!entry || !rules) return null;
  const high = (place.y1 - place.y0) * 10, wide = (place.x1 - place.x0) * 10;
  if (rules.maxLeafMm && high > rules.maxLeafMm.height + .5)
    return `${entry.name}: ${cm(rules.maxLeafMm.height)} cm high at most (this opening is ${cm(high)} cm)`;
  if (rules.maxLeafMm && type !== 'hinged' && wide > rules.maxLeafMm.width + .5)
    return `${entry.name}: ${cm(rules.maxLeafMm.width)} cm wide at most (this opening is ${cm(wide)} cm)`;
  if (rules.minCarcassDepthMm && depth * 10 < rules.minCarcassDepthMm - .5)
    return `${entry.name}: needs a carcass ${cm(rules.minCarcassDepthMm)} cm deep`;
  const pane = glass ? rules.exclusions?.find(rule => rule.material === 'glass' && rule.forbidsHoles && !rule.fallbackVariant) : undefined;
  if (pane) return `${entry.name}: not on a glass door: ${pane.reason}`;
  return null;
}
