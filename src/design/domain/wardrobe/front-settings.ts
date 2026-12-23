import type { HandleFinish, HandleKind, HandleSize } from './material-choices';

/** How a leaf sits on the carcass: what share of the side board's front edge it covers, and whether it sits inside the
 * carcass faces instead of in front of them. */
export interface FrontOverlayDef {
  readonly key: string;
  readonly name: string;
  /** Share of an outer board's thickness the leaf covers: 1 covers it (less half a reveal), .5 shares a board with the
   * next leaf, 0 leaves it showing. */
  readonly cover: number;
  /** The leaf sits between the carcass faces, flush with their front edges, with a reveal all round. */
  readonly inset: boolean;
}

export const FRONT_OVERLAYS = [
  { key: 'full', name: 'Full overlay', cover: 1, inset: false },
  { key: 'half', name: 'Half overlay', cover: .5, inset: false },
  { key: 'inset', name: 'Inset', cover: 0, inset: true },
] as const satisfies readonly FrontOverlayDef[];

export type FrontOverlay = typeof FRONT_OVERLAYS[number]['key'];

/** A front style's id: a platform style's key or a business's own (`b:<business>:<id>`), as the catalog knows it. */
export type FrontStyle = string;

/** The most leaves one door opening can be split into: one hinged on each side, so every leaf hangs on a board. */
export const MAX_LEAVES = 2;

/** Per-leaf handle override; absent fields follow the cabinet's handle settings. */
export interface LeafHandleOverride {
  readonly kind?: HandleKind | undefined;
  readonly size?: HandleSize | undefined;
  readonly finish?: HandleFinish | undefined;
}

/** What a person set on one door opening (`bay.row`) or on one leaf of it (`bay.row.leaf`). Absent fields follow the
 * cabinet: leaves split automatically and hinge on the side nearer the wardrobe's end. */
export interface LeafSettings {
  /** A concealed travel stop on each hinge of this leaf, opening to square. */
  readonly stop90?: boolean | undefined;
  /** How many leaves the opening is split into (only on an opening's key); 0 leaves it open, with no door. */
  readonly leaves?: number | undefined;
  readonly hinge?: 'left' | 'right' | undefined;
  /** The hinge it hangs on (HINGES or an own hinge id); absent: chosen for it. */
  readonly hingeKind?: string | undefined;
  /** Its own front decor (a glass or mirror leaf among wood ones); absent: the cabinet's front decor. */
  readonly decor?: string | undefined;
  /** Its own front style (Slab, Shaker, Profiled edge, Handle rail); absent: the cabinet's front style. */
  readonly style?: FrontStyle | undefined;
  /** Its own handle override (kind, size, finish, or push-to-open); absent: the cabinet's handle. */
  readonly handle?: LeafHandleOverride | undefined;
  /** Only on an opening's key: its door carries on over the opening above it and/or to its right, across the board
   * between (door-groups.ts). */
  readonly join?: readonly DoorJoin[] | undefined;
  /** The type of the front over the opening (front-types.ts): saved on a kitchen fitting's opening (a fridge's door, a
   * flap, a blind corner's front, a cover panel: kitchen/fitting-fronts.ts); absent: its fitting's own, or a hinged door. */
  readonly type?: FrontTypeKey | undefined;
}

/** The sides a door opening's door can be joined on, as saved: up and right (down and left are the neighbour's). */
export const DOOR_JOINS = ['up', 'right'] as const;

export type DoorJoin = typeof DOOR_JOINS[number];

/** The track counts a sliding front runs on: two (leaves alternate back and front) or three (three leaves, one on each). */
export const SLIDING_TRACKS = [2, 3] as const;

export type SlidingTracks = typeof SLIDING_TRACKS[number];

/** The most leaves a sliding front is split into. */
export const MAX_SLIDING_LEAVES = 6;

/** A wardrobe's doors as sliding leaves running across its whole front on a track (sliding-doors.ts), instead of hinged
 * doors over its openings. Every field is optional: absent is the default. */
export interface SlidingFronts {
  /** How many leaves run across the front; absent: the fewest no wider than a leaf one hand moves (sliding-doors.ts). */
  readonly leaves?: number | undefined;
  /** The tracks they run on; absent: 2. Three only for three leaves. */
  readonly tracks?: SlidingTracks | undefined;
  /** A leaf's own front decor (a mirror leaf), keyed by its place from the left ("0", "1", …). */
  readonly decors?: Readonly<Record<string, string>> | undefined;
  /** What carries the leaves: rollers on a bottom track ('bottom', the default) or hangers in the head track ('top'). */
  readonly carriage?: 'bottom' | 'top' | undefined;
  /** How a leaf is made: a frameless board ('board', the default) or an aluminium frame round its infill ('aluminium'). */
  readonly build?: 'aluminium' | 'board' | undefined;
  /** Soft-close dampers at each end of every leaf's run; absent: true. */
  readonly softClose?: boolean | undefined;
  /** An aluminium leaf split into panels by transoms, keyed by its place from the left: the transoms' heights from the
   * leaf's bottom edge (cm) and each panel's own decor from the bottom (absent: the leaf's). */
  readonly panels?: Readonly<Record<string, SlidingPanels>> | undefined;
}

/** One aluminium leaf's panels: where its transoms are and what each panel is made of. */
export interface SlidingPanels {
  readonly at: readonly number[];
  readonly decors?: readonly (string | null | undefined)[] | undefined;
}

/** A cabinet's fronts as saved. Every field is optional: absent is the default, and defaults are never written. */
export interface DesignFronts {
  readonly style?: FrontStyle | undefined;
  readonly overlay?: FrontOverlay | undefined;
  /** Millimetres. */
  readonly reveal?: number | undefined;
  /** Keyed by `leafKey`: bay index from the left, door opening from the bottom, and optionally the leaf from the left. */
  readonly leaves?: Readonly<Record<string, LeafSettings>> | undefined;
  /** An opening with no leaf count of its own has no door: the person puts doors where they want them. Absent: every
   * opening has doors, split automatically (designs saved before doors were placed one by one). */
  readonly openByDefault?: boolean | undefined;
  /** The bays of a kitchen unit a fixed front closes at the top, keyed by bay index from the left: how far down from the
   * unit's top it reaches, cm. A sink comes with one over its bowl (layout/application/projects/bowl-fronts.ts); drawers
   * and doors go under it (door-layout.ts). */
  readonly fixedTop?: Readonly<Record<string, number>> | undefined;
  /** Which hinge fills each rule role on this piece, stamped for business studios; absent: platform role defaults. */
  readonly hinges?: Readonly<Partial<Record<HingeRole, string>>> | undefined;
  /** The doors slide on a track across the whole front (present, even empty: they slide). Hinged leaves' settings in
   * `leaves` stay saved for when the doors hinge again. */
  readonly sliding?: SlidingFronts | undefined;
}

export type HingeKind = 'standard' | 'wide' | 'widest' | 'zero' | 'thick' | 'glass' | 'corner';

export type HingeRole = HingeKind;

/** Every kind of front a cabinet has, by its key (front-types.ts FRONT_TYPES says what each is). */
export type FrontTypeKey = 'hinged' | 'lift-up' | 'drop-down' | 'drawer' | 'pull-out' | 'fixed' | 'sliding' | 'own-face';
