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
  /** The wall it is in, by number; or `at`, the point of the plan its middle is at (`[x, z]`): the wall under it. */
  readonly wall?: number | undefined;
  readonly at?: readonly [number, number] | undefined;
  readonly kind: 'door' | 'window' | 'archway';
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  /** A window's sill height above the floor. */
  readonly sill?: number | undefined;
  /** From the wall's left end inside to the opening's left edge; centred when left out. */
  readonly from?: number | undefined;
  /** A door's hinge side seen from inside the room, and the way it opens. */
  readonly hinge?: 'left' | 'right' | undefined;
  readonly swing?: 'in' | 'out' | undefined;
}

export interface SpecRoom {
  /** A built-in room by name (STUDIO_TEMPLATES), or a rectangle `width` × `depth` inside. */
  readonly template?: string | undefined;
  readonly width?: number | undefined;
  readonly depth?: number | undefined;
  /** Or a plan drawn by its measurements (studio-draw.ts): its outer walls' corners in order, each `[x, z]` on its wall's
   * centre line, and further walls from point to point (the walls between rooms), each with a thickness and height of
   * its own where given. */
  readonly outline?: readonly (readonly [number, number])[] | undefined;
  readonly walls?: readonly { readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly thickness?: number | undefined; readonly height?: number | undefined }[] | undefined;
  /** Wall height (the flat ceiling), and wall thickness. */
  readonly height?: number | undefined;
  readonly thickness?: number | undefined;
  /** The skirting board along the foot of its walls: its size where it is not the usual one, or none. */
  readonly skirting?: 'none' | { readonly height?: number | undefined; readonly thickness?: number | undefined } | undefined;
  readonly openings?: readonly SpecOpening[] | undefined;
  /** Its walls changed one action at a time, in order, before anything stands in it (ROOM_STEPS): a wall split in two or
   * taken out. */
  readonly steps?: readonly SpecRoomStep[] | undefined;
  /** Wall paint: a colour (and a maker's paint id with it) and a finish, on one wall or, with no wall, on all. */
  readonly paint?: readonly SpecPaint[] | undefined;
  /** What is fitted to its walls (FIXTURES): toilets, basins, baths, radiators. */
  readonly fixtures?: readonly SpecRoomPiece[] | undefined;
  /** What stands on its floor (FURNISHINGS): beds, tables, rugs. Placed after the furniture, where there is room. */
  readonly furnishings?: readonly SpecRoomPiece[] | undefined;
}

export interface SpecPaint {
  readonly wall?: number | undefined;
  /** `#rrggbb`. */
  readonly color: string;
  /** A maker's paint by id (the wall paint catalogue), given with its colour. */
  readonly paint?: string | undefined;
  readonly finish?: string | undefined;
}

/** A fixture on a wall or a furnishing on the floor: its kind, where, and how it is fitted, sized and finished. */
export interface SpecRoomPiece {
  /** Its kind; left out only with `change`. */
  readonly kind?: string | undefined;
  /** One already in the room, by its number in the report's list: changed as the other fields say, not added. */
  readonly change?: number | undefined;
  /** With `change`: taken out. */
  readonly remove?: boolean | undefined;
  /** The wall it is on (a fixture needs one); a furnishing without one goes where its kind goes. */
  readonly wall?: number | undefined;
  /** From the wall's left end inside to its middle. */
  readonly at?: number | undefined;
  /** A furnishing's own place on the floor instead of a wall: its middle, and the way it is turned. */
  readonly place?: SpecPlace | undefined;
  /** Its type, of its kind's types (a bed's size, a basin's form). */
  readonly type?: string | undefined;
  /** A fixture fitted the way one of its kind's setups says (wall-hung in a boxing...). */
  readonly setup?: string | undefined;
  readonly width?: number | undefined;
  readonly depth?: number | undefined;
  readonly height?: number | undefined;
  /** A furnishing turned to this angle, degrees. */
  readonly turn?: number | undefined;
  /** Its finishes by group (a fixture's ceramic, metal, front; a furnishing's fabric, wood). */
  readonly finish?: Readonly<Record<string, string>> | undefined;
}

export interface SpecCeiling {
  readonly wall: number;
  /** A ceiling shape by name (CEILING_SHAPES): its starting profile on this wall. */
  readonly shape: string;
  /** Its own profile instead: [from the wall's left end inside, height] pairs, left to right. */
  readonly points?: readonly (readonly [number, number])[] | undefined;
  /** How far it reaches into the room from the wall. */
  readonly depth?: number | undefined;
  /** Turned end for end along its wall. */
  readonly flip?: boolean | undefined;
}

/** One thing done to a piece after it is set out, as a person does it in the editor (application/spec/spec-steps.ts):
 * `do` names the step, the other fields are that step's own. Run in order, each by the editor's own command. */
export interface SpecStep { readonly do: string; readonly [field: string]: string | number | undefined }

/** One thing done to the room's own parts (application/spec/room-steps.ts): as a piece's step, and a point on the floor
 * as `[x, z]` in centimetres. */
export interface SpecRoomStep { readonly do: string; readonly [field: string]: string | number | readonly [number, number] | undefined }

/** Where a piece stands on the floor instead of against a wall: the middle of its footprint (x along wall 1, z out
 * from wall 1's room face, as the built-in rooms lay out) and the way it faces (0: out from wall 1, into the room). */
export interface SpecPlace {
  readonly x: number;
  readonly z: number;
  /** Degrees, turned as a piece turns in the editor. */
  readonly turn?: number | undefined;
}

export interface SpecWardrobe {
  /** Concealed 90° stops by bay.row.leaf, after the layout and steps are built. */
  readonly openingStops?: readonly string[] | undefined;
  /** The wall it stands against; without a room (or a wall) it stands on the open floor beside the others. */
  readonly against?: number | undefined;
  /** Which face of that wall: its front (its room side, the default) or its back, for a wall between two rooms. */
  readonly side?: 'front' | 'back' | undefined;
  /** Fill the wall's free stretch, as Fit between walls does: the carcass and a filler strip at each wall together as wide
   * as it allows, the doors equal. The default when no width is given. */
  readonly fill?: boolean | undefined;
  /** From the wall's left end inside to the wardrobe's left side. */
  readonly from?: number | undefined;
  /** Stands here instead of against a wall (an island, a set's piece); given with neither `against` nor `fill`. */
  readonly place?: SpecPlace | undefined;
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
  /** How it is built, by method family a person chooses (construction/method-registry.ts `inMake`: the carcass, the
   * joints, the back): a method the business offers that can build it, as Make's switches set it. */
  readonly methods?: Readonly<Record<string, string>> | undefined;
  /** Its filler strips to the walls beside it and the ceiling (wall-strips.ts): each as wide as the gap it closes (cm), or
   * true for the gap there is, else the usual width, or 0 for none. Where the gap is another one, the carcass gives way on
   * that side. A wardrobe that fills its stretch of wall has one at each wall it comes to, unless this says otherwise. */
  readonly strips?: Readonly<Partial<Record<import('../wardrobe/wall-strips').StripSide, number | true | undefined>>> | undefined;
  /** Its doors: none (open, the default), hinged, or glass. */
  readonly doors?: 'none' | 'hinged' | 'glass' | undefined;
  /** Its fronts: style, overlay, reveal and per-opening settings (FRONT_STYLES, FRONT_OVERLAYS, the frontReveal parameter's range). */
  readonly fronts?: import('../wardrobe/front-styles').DesignFronts | undefined;
  /** Its handles (HANDLES, HANDLE_FINISHES): kind, centre-to-centre size in mm (or "full"), finish. */
  readonly handle?: { readonly kind?: string | undefined; readonly size?: number | 'full' | undefined; readonly finish?: string | undefined } | undefined;
  /** Who uses it, where that is not the person the home is for (PIECE_USERS): it starts at heights that suit them. */
  readonly usedBy?: import('../ergonomics/piece-users').PieceUser | undefined;
  /** What is done to it after everything above is built, one action each, in order (SPEC_STEPS): add, change or take
   * out a fitting, set a bay's width, a part's finish, a door. Each step is the editor's own command and is refused as
   * the editor refuses it. */
  readonly steps?: readonly SpecStep[] | undefined;
}

/** A storage piece that is not a wardrobe (PIECE_PRESETS: a chest of drawers, a sideboard, a TV unit...), built as its
 * preset builds it at the size asked; its fronts, handles and steps as a wardrobe's. */
export interface SpecStorage extends Pick<SpecWardrobe, 'against' | 'side' | 'from' | 'place' | 'width' | 'height' | 'depth' | 'doors' | 'fronts' | 'handle' | 'methods' | 'strips' | 'usedBy' | 'steps'> {
  /** The preset by id. */
  readonly piece: string;
  /** How high its underside hangs off the floor, for one that hangs on its wall. */
  readonly bottom?: number | undefined;
  /** Its empty carcass, not the piece as the preset builds it. */
  readonly empty?: boolean | undefined;
  /** What its shelves are for, where that is not what its preset's are (a bookcase for sports kit): built strong enough for it. */
  readonly keeps?: import('../wardrobe/purposes').Purpose | undefined;
}

/** An end panel's thickness in cm, or `true`: the unit's own. */
export type SpecPanel = number | true;

/** A kitchen unit from a preset (base, wall and tall cabinets, sink and hob units, appliances housed, end panels). With a
 * wall it stands against it; without one it joins the run of the unit before it, as Add cabinet does. */
export interface SpecKitchenUnit extends Pick<SpecWardrobe, 'openingStops' | 'against' | 'side' | 'from' | 'place' | 'width' | 'height' | 'depth' | 'methods' | 'steps'> {
  /** The kitchen preset by id. */
  readonly unit: string;
  /** How high its underside hangs off the floor (a wall unit or shelf); left out, as high as the studio hangs one. */
  readonly bottom?: number | undefined;
  /** Empty: without the fittings its preset comes with. */
  readonly empty?: boolean | undefined;
  /** The kind of hob a hob, or a cabinet with one built in, has (kitchen/hob-kinds.ts). */
  readonly hob?: string | undefined;
  /** Its end panels, as Size sets them (Left panel, Right panel): each side's thickness in cm, 0 none, or `true` for the
   * unit's own (`endPanelWidthOf`: the workshop's end panel, else its carcass board). A panel stands outside the unit's
   * width, so a unit with a left panel against a wall starts that far from it. */
  readonly panels?: { readonly left?: SpecPanel | undefined; readonly right?: SpecPanel | undefined } | undefined;
}

/** A change to a piece the design already has, by its number in the report. */
export interface SpecEdit extends Pick<SpecWardrobe, 'against' | 'side' | 'from' | 'place' | 'width' | 'height' | 'depth' | 'steps'> {
  readonly piece: number;
  /** How high its underside hangs off the floor: a piece that hangs on its wall. */
  readonly bottom?: number | undefined;
  /** Takes the piece out. */
  readonly remove?: boolean | undefined;
}

/**
 * A furniture set (domain/sets) placed whole: its first leg against a wall at `from` (`fill` makes that leg as long as
 * the wall's free stretch), or its back left corner at `place`, or, with neither, on the open floor beside what is there.
 * Its pieces are then built as the spec's own pieces are, each where the set's layout puts it.
 */
export interface SpecSet {
  /** The set by id (the `furniture-sets` collection). */
  readonly set: string;
  readonly against?: number | undefined;
  readonly from?: number | undefined;
  /** Its first leg runs the wall's free stretch from `from` to the wall's right end. */
  readonly fill?: boolean | undefined;
  readonly place?: SpecPlace | undefined;
  /** How long each leg's floor row is, in order; a leg left out keeps its pieces' own widths. */
  readonly lengths?: readonly (number | null)[] | undefined;
  /** Built the other way round: a row the set turns at its left end turns at its right end, and so on (its other hand). */
  readonly mirrored?: boolean | undefined;
}

export interface DesignSpec {
  readonly specVersion: typeof DESIGN_SPEC_VERSION;
  readonly name?: string | undefined;
  /** How tall the person is who uses the furniture most (cm): new kitchens, desks and benches take heights that suit them,
   * and `maxReach` follows. `null`: no longer set. */
  readonly personHeight?: number | null | undefined;
  /** The highest they reach (cm), which wardrobes are planned by; `null`: no longer set. */
  readonly maxReach?: number | null | undefined;
  /** The kitchens, desks and benches the design has already are set to the heights that suit the person. */
  readonly fitHeights?: boolean | undefined;
  readonly room?: SpecRoom | undefined;
  readonly ceilings?: readonly SpecCeiling[] | undefined;
  readonly wardrobes?: readonly SpecWardrobe[] | undefined;
  readonly storage?: readonly SpecStorage[] | undefined;
  /** Kitchen units, in order along their runs. */
  readonly kitchen?: readonly SpecKitchenUnit[] | undefined;
  /** Furniture sets, each placed whole; built after the spec's own pieces. */
  readonly sets?: readonly SpecSet[] | undefined;
  /** Changes to pieces already there: those of the design a person has open (the page's `change`), before the spec's
   * own pieces are added. */
  readonly edit?: readonly SpecEdit[] | undefined;
  /** Pieces made as long as their wall has room for once all else is built, each by its number: those the design had, then
   * this spec's own in the order they are built. A kitchen cabinet's whole row is fitted. */
  readonly fit?: readonly number[] | undefined;
}

/** Why part of a spec could not be built: where in the spec (`wardrobes[0].from`) and what to do. */
export interface SpecProblem { readonly path: string; readonly message: string }
