import { defineMethod, defineMethodFamily } from './method-registry';
import { hasPlinth, plinthOf } from '../wardrobe/plinth-values';

/**
 * The base a floor-standing piece stands on (B28), the platform's first method family: a plinth frame (two rails and
 * bearers under the base, wardrobes' and storage pieces' default) or adjustable legs with a clip-on plinth board (kitchen
 * units' default, on any piece). Each brings its own boards and fittings (`METHOD_PARTS`, make/method-parts.ts), its
 * parameters, limits, hardware and 3D model (`METHOD_MODELS`). One `plinthHeight` for both (D10). Keys are permanent.
 * See docs/adding-a-construction-method.md.
 */

/** The lowest plinth frame that can be built: measured at 4.8 cm in every joint system, back and carcass board (below
 * it the rails' and bearers' bores break out or run into each other), rounded up to a whole centimetre. 0 stays "no
 * plinth" (`plinthHeight.off`). */
export const PLINTH_FRAME_MIN_CM = 5;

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
    appliesTo: module => !module.sharedPlinth,
    limits: { plinthHeight: { kind: 'range', min: PLINTH_FRAME_MIN_CM, max: Infinity, step: .1 } },
  }),
  defineMethod({
    family: 'base', key: 'legs', label: 'Adjustable legs', model3d: 'legs', parts: 'legs',
    parameters: ['plinthSetback'], hardware: ['leg', 'plinthClip'],
    // B85: the piece's leg winds only between its lowest and highest height; an own leg may give them.
    hardwareLimits: { plinthHeight: 'leg' },
  }),
];
