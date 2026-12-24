import type { ToolKey } from './tools';
import type { FieldDescriptor, FieldProblem } from '../construction/field-descriptors';
import type { OwnItemBuildContext } from '../collection-registry';
/** Domain hardware registry types. Every dimension in a hardware entry is in millimetres (mm) and angles in degrees.
 * Pure data only: no DOM, no Three.js, no brand-locked templates. */
import type { HardwareRulesSpec } from './hardware-rules';
import type { LegFormKey } from './leg-shapes';
import type { RunnerGeometry } from './runner-geometry';
export type { CargoFrameRules, FrameProfileGeometry, HardwareExclusionRule, HardwareRulesSpec } from './hardware-rules';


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
  /** The legs it stands on in sight, while it still lies down. */
  | 'legs'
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
  | 'plinth-board'
  | 'sliding-tracks'
  | 'sliding-leaves'
  | 'sliding-hang'
  | 'sliding-adjust'
  | 'sliding-test'
  | 'wall-strips';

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
  | 'screw'
  | 'slot'
  | 'pocket'
  | 'access';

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
  /** A slot's mouth length in mm (a loose tenon's mortise, a biscuit's groove), `dMm` its width. */
  readonly lengthMm?: number;
}

export interface FixingSpec {
  readonly target: MountTarget;
  readonly fromFace: HoleFace;
  readonly fastenerKind: 'screw' | 'bolt' | 'pin' | 'nail' | 'cam' | 'confirmat' | 'dowel';
  readonly size: string;
  /** The size that stays inside a board thinner than this, where the usual one would come out of it. */
  readonly thin?: { readonly belowMm: number; readonly size: string };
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

export interface AssemblyStageSpec {
  readonly stage: AssemblyStage;
  /** Prerequisite stages that must be completed before this stage can run. */
  readonly requires: readonly AssemblyStage[];
  /** Only the piece that has this stage's hardware or boards (filler strips) names it in its order. Absent: every piece's
   * order does. */
  readonly byHardware?: true;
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
  /** The machine its slots are cut with, where a drill does not cut them (a loose tenon's joiner, a biscuit joiner). */
  readonly cutWith?: string;
  /** The tool it is tightened with, as the plan lists it, where no other line names it (a Cabineo's bit, a Clamex's key). */
  readonly tightenWith?: string;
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
    /** A hardware list writes the spec after the label: the size beside it is one of the product's own, not the spec. */
    readonly specInName?: true;
  };
  /** How Make shows it where it is set out in a piece: a 24 px line icon path, and a short name where the list's label is
   * longer. Null for what Make never sets out as one thing (a grille, a cabinet light; a cargo frame, set out part by
   * part): such an entry is no `PlacedKind` (hardware-registry.ts). */
  readonly make: { readonly icon: string; readonly name?: string } | null;
}

interface DrilledHole { readonly dMm: number; readonly depthMm: number }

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
  /** What a row of choices calls it, where its name is long. */
  readonly short?: string;
  /** The maker's sheet its numbers are from, by name and edition (an own drawer runner's). Make shows it with the product. */
  readonly sheet?: string;
  readonly role?: string;
  readonly softClose?: boolean;
  /** What one costs, euros before VAT, by the entry's unit (a pair, a piece, a metre): the product's own price in place of the
   * entry's `costEur`. */
  readonly priceEur?: number;
  readonly boardThicknessMm?: { readonly min: number; readonly max: number };
  /** In a corner of a drawer's box: the walls it joins, and its holes in the face of one and the end of the other. Millimetres. */
  readonly boxCorner?: { readonly wallMm: { readonly min: number; readonly max: number }; readonly face: DrilledHole; readonly end: DrilledHole };
  /** When it goes in, where that differs from its entry's `assembly.phase` (a dowel hammered through a board in place). */
  readonly phase?: AssemblyStepSpec['phase'];
  /** How far the product adjusts, floor to the underside of what it carries (B85: an own leg's height range). A method's
   * `hardwareLimits` limits a parameter to it. Millimetres. */
  readonly heightMm?: { readonly min: number; readonly max: number };
  /** A furniture leg: which shape it has (leg-shapes.ts) and the heights it is sold in, floor to the underside of the base.
   * A method's `hardwareLimits` limits a parameter to them. Millimetres. */
  readonly leg?: { readonly form: LegFormKey; readonly heightsMm: readonly number[] };
  /** A sliding door gear: what carries the leaves and how much room its tracks take (sliding-doors.ts). Millimetres. */
  readonly track?: SlidingTrackGeometry;
  /** A drawer runner: the box it takes, its holes and how far it opens (runner-geometry.ts). Millimetres. */
  readonly runner?: RunnerGeometry;
  /** A set bought whole that is made in fixed sizes (waste bins): the opening it goes in and what it holds. */
  readonly set?: SetSizeGeometry;
}

/** The size of a set bought whole in fixed sizes, millimetres: the one in a cabinet is the one made for its inside width
 * (wardrobe/fitting-sets.ts), so nothing goes in a cabinet between two of them. */
export interface SetSizeGeometry {
  /** The cabinet it is sold for, over its sides. */
  readonly cabinetMm: number;
  /** The clear width between the sides it is screwed to: its fixings take up the difference between boards. */
  readonly insideMm: { readonly min: number; readonly max: number };
  /** Front to back, and the least clear depth it needs from the cabinet's front edge to its back. */
  readonly depthMm: number;
  readonly insideDepthMm: number;
  readonly heightMm: number;
  /** The bins it carries, litres each, as the 3D view stands them: columns across the frame, each from its front. */
  readonly binsL: readonly (readonly number[])[];
  /** A bin with a lid of its own, by its litres; every set also has a steel lid over its bins (waste-bins-body.ts). */
  readonly liddedL?: number;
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

export interface HardwareEntry {
  /** One camelCase word (hardware.test.ts). `Uncapitalize` rather than `string` so that every entry's type keeps its own word: the types that name
   * hardware (hardware-registry.ts `HardwareKey`, `PlacedKind`) are read from them. */
  readonly key: Uncapitalize<string>;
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
  /** The collection a business narrows this entry's variants through and adds its own to (B48). Only on an
   *  'alternatives' entry whose collection holds the variants themselves; hinges, handles and sliding gear have their
   *  own typed collections. */
  readonly collection?: { readonly key: string; readonly label: string };
  /** The typed collection its products are in where it has one of its own (hinges, handles), for a list that names a product. */
  readonly itemsIn?: string;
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
