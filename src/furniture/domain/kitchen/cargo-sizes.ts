import { CARGO_MECHANISM_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';

/** The sizes a pull-out frame is made in (its baskets, tiers, runners, brackets and what it is mounted on), from its
 * maker's entry. The frame built from them is cargo-pullout.ts's. Centimetres unless noted. */

/** What a frame's runners are screwed to: a side panel, or the board under it. */
export type CargoMount = 'left' | 'right' | 'bottom';

/** The cargo frame as its maker builds it (CARGO_MECHANISM_ENTRY.rules.cargo, millimetres; D5, D7). */
export function cargoFrame() {
  const rules = CARGO_MECHANISM_ENTRY.rules.cargo;
  if (!rules) throw new Error('The cargo mechanism entry declares no cargo frame rules.');
  return rules;
}
/** What a frame in an opening `sw` wide runs on: a side panel while it is slim, the board under it when wider. */
export const cargoMount = (sw: number, own?: CargoMount): CargoMount => own ?? (sw <= cargoFrame().sideMountUpToMm / 10 ? 'left' : 'bottom');
/** The baskets any cargo frame carries: the saved format's range for a pull-out's tiers. */
export const cargoTierRange = (): { readonly min: number; readonly max: number } => cargoFrame().tiers;
/** Whether a pull-out this high (cm) is a larder (tall) frame rather than a base frame. */
export const isTallCargo = (hh: number): boolean => hh >= cargoFrame().tallHeightMm / 10;

/** The tier counts a cargo frame this high (cm) is made with: a base frame up to its most, a tall frame from its fewest. */
export function cargoTierOptions(hh: number, tall = isTallCargo(hh)): readonly number[] {
  const frame = cargoFrame();
  const [lo, hi] = tall ? [frame.tallMinTiers, frame.tiers.max] : [frame.tiers.min, frame.baseMaxTiers];
  return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
}

/** The baskets a frame this high (cm) is built with: the requested count when the frame is made with it, else the standard
 * count: a base frame its fewest (a 3-basket spice unit is chosen), a tall frame one per tier pitch of its height, within
 * its counts. A requested count the frame is not made with (6 baskets in a base unit) is not built: the standard count is. */
export function cargoTierCount(hh: number, requested?: number, tall = isTallCargo(hh)): number {
  if (requested !== undefined && cargoTierOptions(hh, tall).includes(requested)) return requested;
  const frame = cargoFrame();
  if (!tall) return frame.tiers.min;
  return Math.max(frame.tallMinTiers, Math.min(frame.tiers.max, Math.round(hh / (frame.tierPitchMm / 10))));
}

/** The clear width (cm) a basket this wide (mm) needs beside its side-mounted slide, up to the whole millimetre. */
const besideSlide = (basketMm: number) => Math.ceil(basketMm + cargoFrame().slideMm) / 10;
/** The narrowest opening (cm) any pull-out frame goes in: its smallest basket and the slide beside it. */
export const cargoLeastWidth = (): number => besideSlide(cargoFrame().basketsMm[0]!);

/** Basket width over its wires, cm: the widest narrow basket that fits beside its slide, or in a wide opening one cut to it. */
export function cargoBasketWidth(sw: number): number {
  const { basketsMm, sideMountUpToMm, wideGapMm } = cargoFrame();
  if (sw > sideMountUpToMm / 10) return Math.round((sw - wideGapMm / 10) * 10) / 10;
  return (basketsMm.filter(b => besideSlide(b) <= sw + 1e-6).at(-1) ?? basketsMm[0]!) / 10;
}

/** Basket depth: typically 45cm to 50cm (464mm on GTV Movix), fitting comfortably inside depth d. */
export function cargoBasketDepth(d: number): number {
  return Math.max(20, Math.min(d - 6, 50));
}

/** Runner length matching depth (450mm standard GTV Movix PB-KO450BO / PK-L-H45-450, 500mm for deep carcasses). */
export function cargoRunnerLength(d: number): number {
  if (d >= 55) return 50;
  return Math.max(30, Math.min(45, Math.floor((d - 5) / 5) * 5));
}

/** Front fixing bracket count: 2 for a base frame; a tall frame one more at each of the frame's bracket heights it
 * reaches (3 or 4 on the platform's). */
export function cargoBracketCount(hh: number): number {
  return 2 + cargoFrame().bracketHeightsMm.filter(mm => hh >= mm / 10).length;
}
