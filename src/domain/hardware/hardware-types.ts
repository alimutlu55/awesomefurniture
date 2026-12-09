import type { ToolKey } from './tools';
import type { FieldDescriptor, FieldProblem } from '../construction/field-descriptors';
import type { OwnItemBuildContext } from '../catalog/collection-registry';
/** Domain hardware registry types. Every dimension in a hardware entry is in millimetres (mm) and angles in degrees.
 * Pure data only: no DOM, no Three.js, no brand-locked templates. */

export type HardwareCategory =
  | 'rail'
  | 'hinge'
  | 'runner'
  | 'connector'
  | 'support'
  | 'track'
  | 'leg'
  | 'bracket'
  | 'handle'
  | 'plinth'
  | 'lift'
  | 'mechanism'
  | 'lighting'
  | 'fixing';

export type MountTarget =
  | 'side'
  | 'partition'
  | 'top'
  | 'base'
  | 'back'
  | 'shelf'
  | 'door'
  | 'front'
  | 'drawer-box'
  | 'plinth'
  | 'worktop'
  | 'wall'
  | 'floor';

export type AssemblyStage =
  | 'plinth'
  | 'carcass'
  | 'partitions'
  | 'top'
  | 'back'
  | 'inside'
  | 'drawer-boxes'
  | 'drawer-sides'
  | 'drawer-back'
  | 'drawer-runners'
  | 'cargo-frame'
  | 'cargo-baskets'
  | 'drawers'
  | 'drawer-lock'
  | 'fronts'
  | 'drawer-test'
  | 'doors'
  | 'wall'
  | 'sliding-tracks'
  | 'sliding-leaves'
  | 'sliding-hang'
  | 'sliding-adjust'
  | 'sliding-test';

export type HoleReference = 'system32' | 'front-edge' | 'rear-edge' | 'joint-line' | 'centre' | 'rebate';

export type HoleFace = 'inside' | 'outside' | 'front' | 'back' | 'top' | 'bottom' | 'edge';

export type HardwareHoleKind =
  | 'cup'
  | 'plate'
  | 'runner'
  | 'pin'
  | 'handle'
  | 'connector'
  | 'dowel'
  | 'bolt'
  | 'cam'
  | 'pilot'
  | 'screw';

export interface HolePatternSpec {
  readonly reference: HoleReference;
  /** Offset from the reference line in mm (e.g. 37 mm for System 32, 22.5 mm for hinge cup). */
  readonly lineMm: number;
  /** Pitch between holes in mm (e.g. 32 mm on System 32). */
  readonly pitchMm?: number;
  readonly face: HoleFace;
  readonly kind: HardwareHoleKind;
  readonly dMm: number;
  readonly depthMm: number;
  readonly through?: boolean;
  /** Station offsets along the reference line in mm. */
  readonly stationsMm?: readonly number[];
}

export interface FixingSpec {
  readonly target: MountTarget;
  readonly fromFace: HoleFace;
  readonly fastenerKind: 'screw' | 'bolt' | 'pin' | 'nail' | 'cam' | 'confirmat' | 'dowel';
  readonly size: string;
  readonly qtyPerUnit: number;
  readonly purpose?: 'runner-mount' | 'drawer-front' | 'cargo-lock';
  readonly pilotHole?: {
    readonly kind: HardwareHoleKind;
    readonly dMm: number;
    readonly depthMm: number;
  };
}

export interface MotionMemberSpec {
  readonly role: 'cabinet' | 'intermediate' | 'drawer' | 'leaf';
  /** Travel ratio relative to the primary moving element (0 = fixed, 0.5 = half-speed intermediate, 1 = full travel). */
  readonly ratio: number;
  readonly heightMm?: number;
  readonly lengthRatio?: number;
  readonly xOffsetMm?: number;
}

export type MotionSpec =
  | {
      readonly kind: 'swing';
      readonly axis: 'y' | 'x';
      readonly maxAngleDeg: number;
      readonly standoffMm?: number;
    }
  | {
      readonly kind: 'telescope';
      readonly axis: 'z';
      /** Ratio of nominal runner length that extends at full travel. */
      readonly extensionRatio: number;
      /** Ratio of runner length pulled out during open inspection / demonstration (0.7 = 70%). */
      readonly openPullRatio: number;
      readonly members: readonly MotionMemberSpec[];
    }
  | {
      readonly kind: 'slide';
      readonly axis: 'x' | 'z';
      readonly travelRatio: number;
    }
  | {
      readonly kind: 'lift';
      readonly axis: 'x';
      readonly maxAngleDeg: number;
    };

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

export interface AssemblyStageSpec {
  readonly stage: AssemblyStage;
  /** Prerequisite stages that must be completed before this stage can run. */
  readonly requires: readonly AssemblyStage[];
  readonly title: string;
  readonly summary: string;
  /** What not to do: the mistakes a flat-pack manual crosses out for this step. */
  readonly avoid?: readonly string[];
  readonly drill?: string;
  readonly place?: string;
  readonly fix?: string;
}

export interface AssemblyStepSpec {
  readonly stage: AssemblyStage;
  readonly requires: readonly AssemblyStage[];
  readonly phase: 'before-place' | 'lying-before-place' | 'place' | 'hang' | 'after-place' | 'adjust' | 'test';
  readonly fittedFirst?: boolean;
  /** Minutes to fit one, where it differs from its category's (engine/passport.ts FIT_MINUTES): a part of another fitting. */
  readonly minutes?: number;
  readonly adjustAxes?: readonly ('side' | 'height' | 'depth')[];
  readonly testsTravel?: boolean;
  readonly approachFrom: readonly [number, number, number];
  /** The tools it goes in with (tools.ts). */
  readonly tools?: readonly ToolKey[];
  /** How it goes in, in a few words, written beside it while it does ("Turn ½ turn clockwise"). */
  readonly cue?: string;
  readonly instructions: {
    readonly title: string;
    readonly summary: string;
    readonly drill?: string;
    readonly place?: string;
    readonly fix?: string;
  };
}

export interface Model3DPrimitive {
  readonly shape: 'box' | 'cylinder' | 'ring' | 'disc' | 'sphere' | 'channel';
  readonly sizeMm: readonly [number, number, number];
  readonly offsetMm?: readonly [number, number, number];
  readonly axis?: 'x' | 'y' | 'z';
  readonly lod?: 'all' | 'make' | 'studio';
}

export interface HardwareDisplaySpec {
  readonly model3d: {
    readonly family:
      | 'runner-telescope'
      | 'hinge-cup'
      | 'mounting-plate'
      | 'handle'
      | 'rail-tube'
      | 'rail-support'
      | 'shelf-pin'
      | 'fastener'
      | 'cabinet-leg'
      | 'wall-bracket'
      | 'cargo-pullout'
      | 'corner-carousel'
      | 'lift-stay'
      | 'sliding-track'
      | 'sliding-damper'
      | 'frame-profile'
      | 'led-strip';
    readonly primitives: readonly Model3DPrimitive[];
    readonly approachVector: readonly [number, number, number];
  };
  readonly drawingMark: {
    readonly symbol:
      | 'hinge-pivot'
      | 'runner-dashed'
      | 'rail-bar'
      | 'pin-tick'
      | 'handle-bar'
      | 'connector-cross'
      | 'leg-foot'
      | 'bracket-corner'
      | 'track-line'
      | 'lift-arc'
      | 'led-strip';
    readonly strokeDash?: readonly number[];
    readonly label?: string;
  };
  readonly listLine: {
    readonly label: string;
    readonly unit: 'pair' | 'pc' | 'set' | 'm';
    readonly defaultSpec: string;
  };
}

export interface HardwareVariantSpec {
  readonly key: string;
  readonly name: string;
  readonly sizeLabel: string;
  /** What it is called in a step's list, short ("Expanding dowel"), and its size written there ("8 × 30 mm"). */
  readonly label?: string;
  readonly sizeText?: string;
  /** Tools and the way it goes in, where they differ from its entry's (a wooden dowel by hand, an expanding one hammered). */
  readonly tools?: readonly ToolKey[];
  readonly cue?: string;
  readonly sizesMm?: readonly number[];
  readonly fullSpan?: boolean;
  readonly angleDeg?: number;
  readonly projectionMm?: number;
  readonly fixing?: 'through' | 'back' | 'single' | 'none';
  readonly cup?: { readonly d: number; readonly depth: number; readonly fromEdge: number } | null;
  readonly use?: string;
  readonly loadKg?: number;
  /** Own product metadata and datasheet overrides (D7). */
  readonly code?: string;
  readonly supplier?: string;
  readonly picture?: string;
  readonly role?: string;
  readonly softClose?: boolean;
  readonly boardThicknessMm?: { readonly min: number; readonly max: number };
  /** A sliding door gear: what carries the leaves and how much room its tracks take (sliding-doors.ts). Millimetres. */
  readonly track?: SlidingTrackGeometry;
}

/** A groove a sliding gear's track is let into, one per track, millimetres: across the board and into it. */
export interface TrackGroove { readonly widthMm: number; readonly depthMm: number }

/**
 * How a sliding door gear carries its leaves and the room its tracks take, millimetres. The gears here are concealed, as a
 * fitted wardrobe's are: each track is let into a groove routed in the top's underside and the base's top face, flush with
 * the board, so with the doors shut nothing of the gear shows, and the leaves stand between the top and base with only a
 * running gap above and below.
 */
export interface SlidingTrackGeometry {
  /** What carries the leaves' weight: rollers on a track on the base ('bottom'), or hangers in the head track ('top'). */
  readonly carriage: 'bottom' | 'top';
  readonly tracks: 2 | 3;
  /** Depth one track takes from the front: the distance between neighbouring leaves' planes (and their grooves' centres). */
  readonly laneMm: number;
  /** How far the head track stands below the top's underside: 0 when it is let into a groove flush with it. */
  readonly headMm: number;
  /** How far the bottom track (or a top-hung gear's guide) stands above the base: 0 when it is let in flush. */
  readonly floorMm: number;
  /** From the underside of the top down to a leaf's top edge: the gap its guide (or hangers) run in. */
  readonly leafTopMm: number;
  /** From the base board's top face up to a leaf's bottom edge: the gap its rollers (or guide) run in. */
  readonly leafBottomMm: number;
  /** The groove each track is let into under the top, and on the base. */
  readonly headGroove: TrackGroove;
  readonly floorGroove: TrackGroove;
  /** The least board a groove leaves under it, so the top and base keep their strength. */
  readonly minBoardUnderMm: number;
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

export interface HardwareEntry {
  readonly key: string;
  readonly category: HardwareCategory;
  readonly name: string;
  readonly unit: 'pair' | 'pc' | 'set' | 'm';
  readonly mountsOn: readonly MountTarget[];
  readonly sizesMm: readonly number[];
  readonly variants?: readonly HardwareVariantSpec[];
  readonly defaultVariant?: string;
  /** How its variants are chosen: alternatives a person or a rule picks between; parts of one set; sizes the code picks. */
  readonly variantChoice?: 'alternatives' | 'parts' | 'sizes';
  /** Alternatives inside a set (the cargo pull-out's wire or solid basket). */
  readonly alternativeGroups?: readonly { readonly key: string; readonly variants: readonly string[] }[];
  /** How a business declares its own product as a variant of this entry (D7). */
  readonly ownVariant?: {
    readonly fields: readonly FieldDescriptor[];
    build(values: Readonly<Record<string, unknown>>, id: string, context: OwnItemBuildContext): HardwareVariantSpec;
    check(variant: HardwareVariantSpec): readonly FieldProblem[];
  };
  readonly rules: HardwareRulesSpec;
  readonly drilling: readonly HolePatternSpec[];
  readonly fixings: readonly FixingSpec[];
  readonly motion?: MotionSpec;
  readonly assembly: AssemblyStepSpec;
  readonly display: HardwareDisplaySpec;
  readonly source: string;
}
