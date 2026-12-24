import type { Point } from './back-construction';
import type { Vec3 } from '../../../basics/domain/geometry/vec3';
import type { HandleFinish } from '../../../design/domain/wardrobe/material-choices';
import type { CargoPullout } from '../kitchen/cargo-pullout';
import type { PlacedLeg } from '../make/leg-places';
import type { PlacedKind } from '../../../catalogue/domain/hardware/hardware-registry';
import type { Axis, PlacedPart } from '../../../catalogue/domain/hardware/placed-hardware';

/** Bought hardware on its boards: which it joins or sits on, and what some kinds carry with them. */
export interface Fitting extends PlacedPart<PlacedKind> {
  /** A furniture leg's own: its shape, its height, the way its foot stands and where its screws go (leg-places.ts). */
  readonly leg?: PlacedLeg;
  readonly cargo?: CargoPullout;
  readonly slidingLeaf?: number;
  /** The fitting a `fixing` screw holds, by its place in the piece's fitting list. */
  readonly of?: number;
  /** One purchased runner pair, with both stationary and moving attachment boards. */
  readonly runner?: { readonly moving: readonly number[]; readonly fixed: readonly number[] };
  readonly boards: readonly number[];
  /** A pull's own metal when it differs from the piece's. */
  readonly handleFinish?: HandleFinish;
}

/** Where one board's edge meets another's face. */
export interface Joint { readonly face: number; readonly edge: number; readonly axis: Axis; readonly plane: number; readonly side: 1 | -1 }

/** A groove cut in a board for the back to slide into: the rectangle on its face, in the piece's frame. */
export interface Groove { readonly board: number; readonly lo: Vec3; readonly hi: Vec3; readonly outline?: readonly Point[]; readonly kind?: 'rebate' | 'groove' | 'track' }
