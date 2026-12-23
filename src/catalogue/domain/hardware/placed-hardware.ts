import type { Vec3 } from '../../../basics/domain/geometry/vec3';

export type Axis = 0 | 1 | 2;

/** What is drilled. */
export type HoleKind = 'connector' | 'pilot' | 'dowel' | 'cam' | 'bolt' | 'screw' | 'cup' | 'plate' | 'runner' | 'pin' | 'handle' | 'slot'
  /** A connector's housing let into a board's face (a Cabineo's), and the hole a tool reaches a connector through (a
   * Clamex's lever). */
  | 'pocket' | 'access';

/** One hole: in which board, where its mouth is, which way the drill goes in, how wide and deep (0: right through). */
export interface Hole {
  readonly board: number;
  readonly kind: HoleKind;
  readonly at: Vec3;
  readonly axis: Axis;
  readonly sign: 1 | -1;
  readonly d: number;
  readonly depth: number;
  /** The fitting it is drilled for, by its place in the fitting list it was made with. */
  readonly of?: number | undefined;
  /** A slot a joiner cuts rather than a round hole (a loose tenon's mortise, a biscuit's groove): its mouth runs
   * `length` millimetres along the piece's axis `along`, centred on `at`, `d` wide and `depth` deep. A slot drilled as a row
   * of overlapping bores of its width (a Cabineo's pocket) names their centres, millimetres from `at` along it: it is
   * drilled on the machine, not cut at the bench. */
  readonly slot?: { readonly length: number; readonly along: Axis; readonly bores?: readonly number[] | undefined } | undefined;
}

/** Bought hardware, where it goes and the boards it joins or sits on. */
export type FittingKind = 'confirmat' | 'dowel' | 'domino' | 'biscuit' | 'cabineo' | 'clamex' | 'cam' | 'bolt' | 'screw' | 'nail' | 'pin' | 'hinge' | 'plate' | 'runner' | 'handle' | 'rail' | 'support' | 'leg' | 'plinthClip' | 'hanger'
  | 'bracket' | 'drawerLock' | 'drawerCatch'
  /** Sets bought whole and mounted by their maker's template: each is its hardware registry entry's key. */
  | 'pullDownRail' | 'trouserRack' | 'basket' | 'wasteBins' | 'liftFitting' | 'cornerMechanism' | 'applianceKit' | 'shelfBracket'
  /** Sliding doors: the gear (head and bottom tracks with rollers or hangers), a soft-close damper, a length of frame profile. */
  | 'slidingTrack' | 'slidingDamper' | 'slidingProfile'
  /** A leg in sight under the piece, or the frame it stands on (leg-places.ts). */
  | 'furnitureLeg';

/** Bought hardware where it goes in a piece: what it is, where, which way, for what. */
export interface PlacedHardware {
  /** Installation purpose separates drawer and cargo hardware from structural cabinet connections. */
  readonly purpose?: 'runner-mount' | 'drawer-front' | 'front-fixing' | 'cargo-lock'
    /** A drawer box's own joints, in the order it goes together: bolts into the front, sides, back, the bottom's screws; then
     * what locks it on its runners. */
    | 'box-front' | 'box-sides' | 'box-back' | 'box-bottom' | 'drawer-plate' | 'drawer-lock' | 'drawer-catch'
    /** A screw that holds a piece of hardware (`of`) to its board: a hinge's, a plate's, a handle's, a leg's. */
    | 'fixing'
    /** A screw that fixes the piece to the building (a wall plug and screw): the fixing follows the wall. */
    | 'wall-fixing'
    /** A screw through a side or the top into the batten of a filler strip, from inside the piece (strip-joints.ts). */
    | 'strip-fixing'
    /** Concealed hinge cranking application derived from actual overlay on the upright. */
    | 'full-overlay' | 'half-overlay' | 'inset';
  readonly kind: FittingKind;
  readonly at: Vec3;
  readonly axis: Axis;
  /** Its size as sold, millimetres ("7 × 50", "550"); absent when it has one size. */
  readonly size?: string;
  /** The catalog item id for collection-backed fittings (hinges, handles). */
  readonly item?: string;
}
