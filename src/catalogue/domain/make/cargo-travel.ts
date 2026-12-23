/**
 * How far a cargo's or a larder's pull-out frame comes out. Apart from the motions of a piece's fronts (front-motions.ts),
 * so the frame's body in the room (fit/cargo-body.ts) reads it without what opens a front. Centimetres.
 */
import { CARGO_MECHANISM_ENTRY } from '../hardware/hardware-registry';

const OPEN_PULL_RATIO = CARGO_MECHANISM_ENTRY.motion?.kind === 'telescope' ? CARGO_MECHANISM_ENTRY.motion.openPullRatio : .7;
/** How far a pull-out frame (a cargo's, a larder's) comes out on its own runners: the share of their length they open to. */
export const cargoTravel = (cargo: { readonly runners: { readonly length: number } }) => cargo.runners.length * OPEN_PULL_RATIO;
