import { HINGE_ENTRY } from '../../domain/hardware/hinges-hardware';
import { frontThicknessOf } from '../../domain/wardrobe/front-values';

/**
 * The home page's door study: one hinged leaf seen from above, opening on the standard concealed hinge. Every figure the
 * page prints and every point it draws comes from `doorSwing`, so the drawing and the readout are the same calculation.
 * Millimetres; y is negative in front of the wardrobe (into the room).
 */
export const DOOR_STUDY = {
  /** The leaf's width. */
  leaf: 600,
  /** Its thickness, a new piece's door (front-values.ts). */
  thickness: Math.round(frontThicknessOf({}) * 10),
  /** How far the standard hinge opens. */
  maxAngle: HINGE_ENTRY.motion?.kind === 'swing' ? HINGE_ENTRY.motion.maxAngleDeg : 110,
  /** The carcass behind it: two leaves wide, a wardrobe's depth. */
  carcass: { w: 1200, d: 600 },
} as const;

export interface DoorSwing {
  readonly angle: number;
  /** The leading edge, the hinge at the origin. */
  readonly edge: { readonly x: number; readonly y: number };
  /** How far the edge stands in front of the wardrobe now: leaf × sin θ. */
  readonly into: number;
  /** The length of arc the edge has travelled: leaf × θ in radians. */
  readonly travelled: number;
  /** The floor the door has needed so far: the most it has stood in front, leaf × sin of the widest angle up to 90°. */
  readonly clear: number;
}

export function doorSwing(angle: number, leaf: number = DOOR_STUDY.leaf): DoorSwing {
  const a = Math.max(0, Math.min(DOOR_STUDY.maxAngle, angle)), rad = a * Math.PI / 180;
  return {
    angle: a,
    edge: { x: leaf * Math.cos(rad), y: -leaf * Math.sin(rad) },
    into: leaf * Math.sin(rad),
    travelled: leaf * rad,
    clear: leaf * Math.sin(Math.min(rad, Math.PI / 2)),
  };
}

/** The SVG arc the edge has travelled from closed to `angle`. */
export function swingArc(angle: number, leaf: number = DOOR_STUDY.leaf): string {
  const end = doorSwing(angle, leaf).edge;
  return `M${leaf} 0A${leaf} ${leaf} 0 0 0 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}
