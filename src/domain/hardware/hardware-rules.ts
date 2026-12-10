/** The rules a hardware entry carries (`HardwareEntry.rules`): clearances, board limits and the mechanism's own sizes.
 * Millimetres. Split from hardware-types.ts, which re-exports them. */

export interface HardwareExclusionRule {
  readonly material: 'glass';
  readonly forbidsHoles: boolean;
  readonly fallbackVariant?: string;
  readonly reason: string;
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
  readonly maxSpanMm?: Readonly<Record<number, number>> | number;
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
  readonly systemLineMm?: number;
  readonly pitchMm?: number;
  readonly exclusions?: readonly HardwareExclusionRule[];
  readonly costEur?: number;
  /** The most it carries in use, kilograms: per pair of runners, per pull-down rail (the engine's load checks). */
  readonly ratedLoadKg?: number;
  /** An aluminium sliding door frame's profiles (SLIDING_PROFILE_ENTRY). */
  readonly frameProfileMm?: FrameProfileGeometry;
  /** Concealed hinge cup limits (mm): diameter range, boring rim-to-edge range, and minimum board behind the cup. */
  readonly cupMm?: {
    readonly d: { readonly min: number; readonly max: number };
    readonly rim: { readonly min: number; readonly max: number };
    readonly behind: number;
  };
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
}
