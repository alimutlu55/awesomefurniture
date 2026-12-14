/**
 * A design spec: a short description of the result (the room, what comes down from its ceiling, the
 * wardrobes and what they hold) that an agent or a person writes instead of building it step by step.
 * The interpreter (application/spec/build-from-spec.ts) builds it with the editor's own commands, so the
 * result obeys every rule the editor does. It is plain, versioned JSON so it can be stored and sent as is;
 * infrastructure/serialization/design-spec-codec.ts checks it and publishes its JSON Schema.
 *
 * Centimetres. Walls are numbered from 1. A room built from a width and depth (or a built-in room) has
 * wall 1 at the back (the wardrobe wall), then 2 on the right, 3 at the front, 4 on the left. "From"
 * distances along a wall are measured inside the room from the wall's left end, as you face the wall.
 * Allowed names (room templates, ceiling shapes, wardrobe shapes, possessions) are the registries'
 * keys; the codec reads them from the registries, never from a copy.
 */

export const DESIGN_SPEC_VERSION = 1;

export interface SpecOpening {
  readonly wall: number;
  readonly kind: 'door' | 'window' | 'archway';
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  /** A window's sill height above the floor. */
  readonly sill?: number | undefined;
  /** From the wall's left end inside to the opening's left edge; centred when left out. */
  readonly from?: number | undefined;
}

export interface SpecRoom {
  /** A built-in room by name (STUDIO_TEMPLATES), or a rectangle `width` × `depth` inside. */
  readonly template?: string | undefined;
  readonly width?: number | undefined;
  readonly depth?: number | undefined;
  /** Wall height (the flat ceiling), and wall thickness. */
  readonly height?: number | undefined;
  readonly thickness?: number | undefined;
  readonly openings?: readonly SpecOpening[] | undefined;
}

export interface SpecCeiling {
  readonly wall: number;
  /** A ceiling shape by name (CEILING_SHAPES): its starting profile on this wall. */
  readonly shape: string;
  /** Its own profile instead: [from the wall's left end inside, height] pairs, left to right. */
  readonly points?: readonly (readonly [number, number])[] | undefined;
  /** How far it reaches into the room from the wall. */
  readonly depth?: number | undefined;
}

/** One thing done to a piece after it is set out, as a person does it in the editor (application/spec/spec-steps.ts):
 * `do` names the step, the other fields are that step's own. Run in order, each by the editor's own command. */
export interface SpecStep { readonly do: string; readonly [field: string]: string | number | undefined }

export interface SpecWardrobe {
  /** The wall it stands against; without a room (or a wall) it stands on the open floor beside the others. */
  readonly against?: number | undefined;
  /** Fill the wall's free stretch, as wide as it allows. The default when no width is given. */
  readonly fill?: boolean | undefined;
  /** From the wall's left end inside to the wardrobe's left side. */
  readonly from?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly depth?: number | undefined;
  /** A wardrobe shape by name (SHAPE_TEMPLATES). Under a ceiling that comes down it takes that ceiling's shape. */
  readonly shape?: string | undefined;
  /** What it should hold, by possession (POSSESSIONS): Auto design plans for exactly these. */
  readonly for?: Readonly<Record<string, number>> | undefined;
  /** Plan its fittings with Auto design; on by default when `for` is given. */
  readonly autoDesign?: boolean | undefined;
  /** Its front as drawn (domain/sketch): boards, what each space holds and how it closes. Built instead of Auto design;
   * its doors follow the spaces, keeping `fronts`' style, overlay and reveal. */
  readonly layout?: import('../sketch/sketch').SketchNode | undefined;
  /** Its rounded corners: a leg in cm, a curve (CORNER_CURVES) and which corners. Built only where
   * the business makes a rounded corner of that curve, refused with the reason otherwise. */
  readonly corners?: import('../wardrobe/shape/piece-corners').PieceCorners | undefined;
  /** Its doors: none (open, the default), hinged, or glass. */
  readonly doors?: 'none' | 'hinged' | 'glass' | undefined;
  /** Its fronts: style, overlay, reveal and per-opening settings (FRONT_STYLES, FRONT_OVERLAYS, the frontReveal parameter's range). */
  readonly fronts?: import('../wardrobe/front-styles').DesignFronts | undefined;
  /** Its handles (HANDLES, HANDLE_FINISHES): kind, centre-to-centre size in mm (or "full"), finish. */
  readonly handle?: { readonly kind?: string | undefined; readonly size?: number | 'full' | undefined; readonly finish?: string | undefined } | undefined;
  /** What is done to it after everything above is built, one action each, in order (SPEC_STEPS): add, change or take
   * out a fitting, set a bay's width, a part's finish, a door. Each step is the editor's own command and is refused as
   * the editor refuses it. */
  readonly steps?: readonly SpecStep[] | undefined;
}

export interface DesignSpec {
  readonly specVersion: typeof DESIGN_SPEC_VERSION;
  readonly name?: string | undefined;
  readonly room?: SpecRoom | undefined;
  readonly ceilings?: readonly SpecCeiling[] | undefined;
  readonly wardrobes?: readonly SpecWardrobe[] | undefined;
}

/** Why part of a spec could not be built: where in the spec (`wardrobes[0].from`) and what to do. */
export interface SpecProblem { readonly path: string; readonly message: string }
