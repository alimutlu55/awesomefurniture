/** The rules a hardware entry carries (`HardwareEntry.rules`): clearances, board limits and the mechanism's own sizes.
 * Millimetres. Split from hardware-types.ts, which re-exports them. */

export interface HardwareExclusionRule {
  readonly material: 'glass';
  readonly forbidsHoles: boolean;
  readonly fallbackVariant?: string;
  readonly reason: string;
}

/** A cargo pull-out frame as its maker builds it, in millimetres. */
export interface CargoFrameRules {
  /** The baskets any frame carries: fewer is a shelf, more leaves no room to lift a bottle out. */
  readonly tiers: { readonly min: number; readonly max: number };
  /** A frame this tall or taller is a larder (tall) frame; a lower one is a base frame. */
  readonly tallHeightMm: number;
  /** The most baskets a base frame carries, and the fewest a tall frame does. */
  readonly baseMaxTiers: number;
  readonly tallMinTiers: number;
  /** A tall frame's baskets when none is chosen: one per this much of its height. */
  readonly tierPitchMm: number;
  /** A tall frame takes one more front fixing bracket at each of these heights it reaches (a base frame has two). */
  readonly bracketHeightsMm: readonly number[];
  /** The baskets made for a narrow frame, over their wires, narrowest first. */
  readonly basketsMm: readonly number[];
  /** The room a side-mounted slide takes beside the basket: its cabinet member and the one that rides in it. */
  readonly slideMm: number;
  /** A frame in an opening up to this wide hangs on one side panel; a wider one stands on the base, its basket this much
   * narrower than the opening. */
  readonly sideMountUpToMm: number;
  readonly wideGapMm: number;
}

/** What a connector set in a slot in each board needs of the two (a loose tenon, a biscuit, a Clamex): how far it reaches
 * across the joint into both together, and how long it is along it. Millimetres. */
export interface SlottedRules {
  readonly acrossMm: number;
  readonly alongMm: number;
}

export interface HardwareRulesSpec {
  readonly clearanceMm: {
    readonly side?: number;
    readonly frontSetback?: number;
    readonly rearGap?: number;
    readonly topDrop?: number;
    readonly bottomGap?: number;
    readonly reveal?: number;
    readonly standoff?: number;
    readonly endCutShort?: number;
    /** A hinge's plate and arm keep this clear of anything that pulls out past them (a drawer, its box and runners). */
    readonly pullout?: number;
    /** Closed door back-face buffer gap in front of the carcass front edge (silicone damper / bumper thickness). */
    readonly bumper?: number;
    /** Hinge-side drawer packer strip width when a drawer stack shares height with a hinge plate/arm. */
    readonly spacer?: number;
    /** Stamped metal lip thickness of an edge pull or rebated profile pull. */
    readonly edgeLip?: number;
  };
  readonly boardThicknessMm: {
    readonly min: number;
    readonly max: number;
    readonly standard: readonly number[];
  };
  readonly minCarcassDepthMm?: number;
  /** The longest it spans without a support between its ends: one figure, or one per board thickness (mm) it rests in. */
  readonly maxSpanMm?: Readonly<Record<number, number>> | number;
  /** A shorter span under a heavy load (a rail of coats): from `fromKgPerMetre` of load on it, at most `maxSpanMm`. */
  readonly heavySpan?: { readonly fromKgPerMetre: number; readonly maxSpanMm: number };
  readonly maxLeafMm?: { readonly width: number; readonly height: number };
  /** The narrowest leaf it carries well (a sliding leaf narrower than this racks as it runs). */
  readonly minLeafWidthMm?: number;
  /** How far neighbouring leaves on different tracks overlap when closed, so no gap shows between them. */
  readonly overlapMm?: number;
  /** Upper threshold in mm -> quantity required (e.g. door height -> hinge count). */
  readonly quantityByHeightMm?: readonly (readonly [number, number])[];
  readonly edgeInsetMm?: number;
  /** The nearest a fitting may come to the end it is set in from, when it has to move from `edgeInsetMm`. */
  readonly minEdgeInsetMm?: number;
  readonly maxSpacingMm?: number;
  /** How far a board must reach past the face of what is fixed to it to take the fixing (a nail through a back). */
  readonly minReachMm?: number;
  /** How wide a fitting stands, across its foot (a leg's diameter): what it needs clear around it. */
  readonly footprintMm?: number;
  readonly systemLineMm?: number;
  readonly pitchMm?: number;
  readonly exclusions?: readonly HardwareExclusionRule[];
  readonly costEur?: number;
  /** The most one carries in use, kilograms, counted as Make lists it: a pair of runners, a pull-down rail, a pair of
   * wall hangers, one leg, one shelf support (the engine's load checks). A product's own `loadKg` comes before it. */
  readonly ratedLoadKg?: number;
  /** An aluminium sliding door frame's profiles (SLIDING_PROFILE_ENTRY). */
  readonly frameProfileMm?: FrameProfileGeometry;
  /** What a rail needs to hang facing the front, across a shallow piece (RAIL_ENTRY): the space's width and the piece's
   * outer depth. */
  readonly frontFacingMm?: { readonly minWidth: number; readonly minDepth: number };
  /** A cargo pull-out frame's baskets and heights (CARGO_MECHANISM_ENTRY): a business's own frame brings its own. */
  readonly cargo?: CargoFrameRules;
  /** Concealed hinge cup limits (mm): diameter range, boring rim-to-edge range, and minimum board behind the cup. */
  readonly cupMm?: {
    readonly d: { readonly min: number; readonly max: number };
    readonly rim: { readonly min: number; readonly max: number };
    readonly behind: number;
  };
  /** A connector set in a slot in each board: what it needs of them. */
  readonly slotted?: SlottedRules;
}

/** An aluminium sliding door frame: the profiles round an infill (board, mirror or glass), millimetres. */
export interface FrameProfileGeometry {
  /** Face width of the upright handle profile at each side of a leaf: the grip. */
  readonly stileMm: number;
  /** Face height of the top and bottom rails. */
  readonly railMm: number;
  /** Face height of a transom between two panels of a split leaf. */
  readonly transomMm: number;
  /** Depth of the frame front to back (the handle profile is the deepest part). */
  readonly depthMm: number;
  /** Infill thicknesses the profile takes: a board, and glass or mirror. */
  readonly infillMm: { readonly board: number; readonly glass: number };
  /** How far an infill runs into the profile's channel on each edge: it is cut this much larger than the opening. */
  readonly engageMm: number;
  /** The wall between a transom's two channels. The infills either side of it meet there, so each runs into it no further
   * than half of what is left of its face. */
  readonly transomWebMm: number;
}
