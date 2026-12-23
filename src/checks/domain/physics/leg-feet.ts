import type { Fitting } from '../../../furniture/domain/boards/joinery';
import { hardware } from '../../../catalogue/domain/hardware/hardware-registry';
import type { HardwareEntry } from '../../../catalogue/domain/hardware/hardware-types';
import { footHalf, legFeet } from '../../../furniture/domain/make/leg-places';

/** One leg as the load checks read it: its hardware, how many feet it stands on, and how far forward the foremost reaches (cm
 * from the piece's back). A frame stands on four and those between. */
export interface StandingLeg { readonly entry: HardwareEntry; readonly feet: number; readonly front: number }

/** Every leg under a piece, plain or in sight. */
export function standingLegs(fittings: readonly Fitting[]): StandingLeg[] {
  return fittings.flatMap(f => {
    const entry = hardware(f.kind);
    if (entry?.category !== 'leg') return [];
    const half = f.leg ? footHalf(f.leg.form) : (entry.rules.footprintMm ?? 0) / 20;
    const feet = f.leg ? legFeet(f.at[0], f.at[2], f.leg) : [[f.at[0], f.at[2]] as const];
    return [{ entry, feet: feet.length, front: Math.max(...feet.map(([, z]) => z)) + half }];
  });
}
