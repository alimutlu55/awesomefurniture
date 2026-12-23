import { defineMethod, defineMethodFamily } from '../../../catalogue/domain/construction/method-registry';
import { hasPlinth, plinthOf } from '../wardrobe/plinth-values';
import { openFloorsOf } from '../wardrobe/open-floor';
import { roundedCorners } from '../../../design/domain/wardrobe/shape/piece-corners';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

/**
 * The base a floor-standing piece stands on (B28), the platform's first method family: a plinth frame (two rails and
 * bearers under the base, wardrobes' and storage pieces' default), adjustable legs with a clip-on plinth board (kitchen
 * units' default, on any piece), or legs a person sees, with the floor open under it (chosen in Legs & top). Each brings its own boards and fittings (`METHOD_PARTS`, make/method-parts.ts), its
 * parameters, limits, hardware and 3D model (`METHOD_MODELS`). One `plinthHeight` for both (D10). Keys are permanent.
 */

/** The lowest plinth frame that can be built: measured at 4.8 cm in every joint system, back and carcass board (below
 * it the rails' and bearers' bores break out or run into each other), rounded up to a whole centimetre. 0 stays "no
 * plinth" (`plinthHeight.off`). */
export const PLINTH_FRAME_MIN_CM = 5;

/** The least width and depth legs stand under: a plate at each corner of the base, clear of the joints at its ends
 * (make/leg-places.ts). Centimetres. */
export const LEGS_LEAST_CM = { w: 25, d: 20 } as const;
/** Why furniture legs cannot carry the piece, said so the person knows what to change, or nothing: each is screwed up into a
 * flat floor board. */
function legsProblem(design: EditorDesign): string | undefined {
  if (openFloorsOf(design).size) return 'legs are screwed under the floor board: close the section that is open to the floor first';
  if (roundedCorners(design).some(corner => corner === 'bottomLeft' || corner === 'bottomRight')) return 'a leg needs a flat floor board at each corner: make the bottom corners square first';
  if (design.w < LEGS_LEAST_CM.w - 1e-9) return `it is too narrow for legs: make it at least ${LEGS_LEAST_CM.w} cm wide first`;
  if (design.d < LEGS_LEAST_CM.d - 1e-9) return `it is too shallow for legs: make it at least ${LEGS_LEAST_CM.d} cm deep first`;
  return undefined;
}

export const BASE = defineMethodFamily({
  key: 'base', label: 'Base',
  // Every kind has floor-standing pieces; `builds` leaves out a wall unit, a fixture or a piece on a 0 cm plinth.
  appliesTo: () => true,
  builds: design => hasPlinth(design) && plinthOf(design) > 0,
  default: { wardrobe: 'plinth', kitchen: 'legs' },
});

export const BASE_METHODS = [
  defineMethod({
    family: 'base', key: 'plinth', label: 'Plinth frame', model3d: 'plinth-frame', parts: 'plinth-frame',
    // A frame under a kitchen unit is not offered: the run's plinth board is the kitchen's.
    appliesTo: traits => !traits.sharedPlinth,
    limits: { plinthHeight: { kind: 'range', min: PLINTH_FRAME_MIN_CM, max: Infinity, step: .1 } },
  }),
  defineMethod({
    family: 'base', key: 'legs', label: 'Adjustable legs', model3d: 'legs', parts: 'legs',
    parameters: ['plinthSetback'], hardware: ['leg', 'plinthClip'],
    // B85: the piece's leg winds only between its lowest and highest height; an own leg may give them.
    hardwareLimits: { plinthHeight: 'leg' },
  }),
  defineMethod({
    family: 'base', key: 'open-legs', label: 'Furniture legs', model3d: 'furniture-legs', parts: 'furniture-legs',
    // A kitchen unit's plinth is its run's.
    appliesTo: traits => !traits.sharedPlinth,
    // Its legs, and the plain adjustable ones that help a wide piece in the middle, out of sight.
    hardware: ['furnitureLeg', 'leg'],
    // The heights its legs are sold in.
    hardwareLimits: { plinthHeight: 'furnitureLeg' },
    cannotBuild: legsProblem,
  }),
];
