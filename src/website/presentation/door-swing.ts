import { HINGE_ENTRY } from '../../catalogue/domain/hardware/hinges-hardware';
import { unstockedFrontThickness } from '../../furniture/domain/wardrobe/front-values';
import { doorSwingAt, swingArcAt, type DoorSwing } from './door-swing-math';

export type { DoorSwing };

/**
 * The home page's door study: one hinged leaf seen from above, opening on the standard concealed hinge. Every figure the
 * page prints and every point it draws comes from `doorSwing`, so the drawing and the readout are the same calculation.
 * Millimetres; y is negative in front of the wardrobe (into the room).
 */
export const DOOR_STUDY = {
  /** The leaf's width. */
  leaf: 600,
  /** Its thickness, a new piece's door (front-values.ts). */
  thickness: Math.round(unstockedFrontThickness() * 10),
  /** How far the standard hinge opens. */
  maxAngle: HINGE_ENTRY.motion?.kind === 'swing' ? HINGE_ENTRY.motion.maxAngleDeg : 110,
  /** The carcass behind it: two leaves wide, a wardrobe's depth. */
  carcass: { w: 1200, d: 600 },
} as const;

export function doorSwing(angle: number, leaf: number = DOOR_STUDY.leaf): DoorSwing {
  return doorSwingAt(angle, leaf, DOOR_STUDY.maxAngle);
}

/** The SVG arc the edge has travelled from closed to `angle`. */
export function swingArc(angle: number, leaf: number = DOOR_STUDY.leaf): string {
  return swingArcAt(angle, leaf, DOOR_STUDY.maxAngle);
}
