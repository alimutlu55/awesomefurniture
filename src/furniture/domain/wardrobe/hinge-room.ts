import type { HingeCranking, HingeGeometrySpec } from './hinge-kinematics';

/** The room a hinge and its open door take from the bay behind them: what stands or pulls out there must clear it. */

/** How far a hinge's plate and arm stand into the bay from the upright's face, cm: further for a door inside the carcass,
 * whose arm is cranked more and, on a zero-protrusion hinge, stands on a higher plate. */
export function hingeReach(cranking: HingeCranking, plateHeightMm: number, spec: HingeGeometrySpec): number {
  const crankArm = cranking === 'half' ? spec.crankHalfArmMm : cranking === 'inset' ? spec.crankInsetArmMm : spec.crankFullArmMm;
  return (spec.plateBaseThicknessMm + plateHeightMm + crankArm + 5) / 10;
}

/** How far a door open square stands into the bay past the upright's face, mm, on a hinge that is not zero-protrusion (a
 * door on one of those stands clear of it): the hinge's throw, or the door's own thickness inside the carcass. */
export const doorStandsIn = (overlayMm: number, doorThicknessMm: number, plateHeightMm: number, spec: HingeGeometrySpec): number =>
  Math.max(doorThicknessMm - overlayMm, spec.standardProtrusion90Mm + plateHeightMm);

/** How far the corner of a door at its hinges comes over toward its other side as it opens, mm: off the upright it covers,
 * and as far into the bay as the open door stands. The hinge that comes over most is meant, so a door has the room on any. */
export const hingeThrow = (overlayMm: number, doorThicknessMm: number, spec: HingeGeometrySpec): number =>
  overlayMm + doorStandsIn(overlayMm, doorThicknessMm, 0, spec);
