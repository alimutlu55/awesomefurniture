/**
 * Pure door-swing trigonometry shared between the build-time drawing (`door-swing.ts`) and browser scroll motion
 * (`home-motion.ts`), keeping hardware/front registries out of the browser marketing bundle.
 */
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

export function doorSwingAt(angle: number, leaf: number, maxAngle: number): DoorSwing {
  const a = Math.max(0, Math.min(maxAngle, angle)), rad = a * Math.PI / 180;
  return {
    angle: a,
    edge: { x: leaf * Math.cos(rad), y: -leaf * Math.sin(rad) },
    into: leaf * Math.sin(rad),
    travelled: leaf * rad,
    clear: leaf * Math.sin(Math.min(rad, Math.PI / 2)),
  };
}

/** The SVG arc the edge has travelled from closed to `angle`. */
export function swingArcAt(angle: number, leaf: number, maxAngle: number): string {
  const end = doorSwingAt(angle, leaf, maxAngle).edge;
  return `M${leaf} 0A${leaf} ${leaf} 0 0 0 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}
