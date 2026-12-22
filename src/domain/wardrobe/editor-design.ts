import type { ItemKind, StoragePurpose, WardrobePreferences } from './wardrobe';
import type { WardrobeShape } from './shape/wardrobe-shape';
import type { KitchenUnitKey } from '../kitchen/kitchen-units';
import type { FrontStyle, LeafHandleOverride } from './front-styles';
import type { CableHole } from './cable-hole';

/** Serializable layout intent: distinguishes stacked/full-width items from
 * pinned coordinates and retains divider travel regions. No camera or selection. */
export interface EditorItem {
  id?: string | undefined;
  thicknessMm?: number | undefined;
  decorId?: string | undefined;
  k: ItemKind; h: number; f?: 'Oak' | 'White' | 'Walnut' | 'Graphite' | 'Sage' | null | undefined; decor?: string | undefined; purpose?: StoragePurpose | undefined;
  w?: number | undefined; x?: number | undefined; y?: number | undefined; ax?: 'l' | 'c' | 'r' | undefined; front?: boolean | undefined; boxes?: number | undefined;
  tiers?: number | undefined; basketStyle?: 'wire' | 'solid' | undefined; cargoMount?: 'left' | 'right' | 'bottom' | undefined;
  /** How a shoe pull-out's tray lies (shoe-tray.ts): absent, flat. */
  tray?: 'flat' | 'angled' | undefined;
  /** Which set of a fitting bought in fixed sizes, where a tall and a low one go in (waste bins: fitting-sets.ts); absent: the
   * tall one. */
  set?: 'low' | undefined;
  /** The insert standing in a drawer (drawer-inserts.ts); absent: none. */
  insert?: string | undefined;
  /** Its own front's style and handle (a drawer's, a pull-out's, a dishwasher's); absent: the piece's. A front its fitting
   * hangs on the carcass keeps its own under its opening instead (`fronts.leaves`). */
  style?: FrontStyle | undefined; handle?: LeafHandleOverride | undefined;
  /** Which side a side-hung door or upright pull hinges on ('left' puts the handle on the right; 'right' on the left). */
  hinge?: 'left' | 'right' | undefined;
  /** A Shelves fitting's shelves, each one's height in centimetres above the fitting's bottom (on pins), or with how it is
   * held (`{ at, held: 'fixed' }`); none: where they are placed over its span (kitchen/cupboard-shelves.ts). */
  shelves?: ShelfEntry[] | undefined;
}
/** One shelf of a Shelves fitting: its height above the fitting's bottom, resting on pins, or a fixed one. */
export type ShelfEntry = number | { at: number; held: 'pins' | 'fixed' };
export interface EditorDivider {
  id?: string | undefined;
  thicknessMm?: number | undefined;
  decorId?: string | undefined;
  i: number; orientation: 'horizontal' | 'vertical';
  /** Wanted top, in section coordinates. The drawn top is the lower of this and the slope, so a divider grows back when the slope rises. */
  want?: number | undefined;
  /** How a loose shelf board is held (kitchen/cupboard-shelves.ts ShelfHold): on four pins, adjusted up and down; absent,
   * fixed between the boards beside it. */
  held?: 'pins' | undefined;
  /** An automatic divider follows the roof across its depth, rather than ending on a flat plane. */
  roofFit?: boolean | undefined;
  x?: number | undefined; y?: number | undefined; x0?: number | undefined; x1?: number | undefined; y0?: number | undefined; y1?: number | undefined;
  area?: { x0: number; x1: number; y0: number; y1: number } | undefined;
}
export type EditorProfile = { -readonly [K in keyof Omit<WardrobePreferences, 'budget'>]: Omit<WardrobePreferences, 'budget'>[K] } & { reachStd?: number | undefined; engaged?: boolean | undefined };
export interface EditorLayout {
  cabinetId: number;
  weights: number[];
  reachStd?: number | undefined;
  engaged?: boolean | undefined;
  reachLine?: boolean | undefined;
  doorHang?: 'left' | 'right' | undefined;
  proposal: { title: string; summary: string } | null;
}
export interface EditorDesign {
  /** How it is put together, chosen in Make; absent uses the defaults. */
  construction?: import('../make/make-construction').Construction | undefined;
  /** Plinth height of a floor-standing piece in centimetres; absent retains the legacy 80 mm construction. */
  plinthHeight?: number | undefined;
  /** How far a kitchen floor unit's plinth stands back from the fronts, in centimetres; absent is the leg's 60 mm. */
  plinthSetback?: number | undefined;
  /** How it stands (piece-stand.ts): on a plinth, on the floor with no plinth, or hung on a wall; absent: what its kind does. */
  stands?: import('../furniture/piece-stand').PieceStand | undefined;
  /** How its drawers show their fronts where no door covers them (drawer-fronts.ts): over the carcass in the piece's overlay
   * and reveal; absent: set inside the carcass (every design saved before C5). */
  drawerFronts?: 'overlay' | undefined;
  /** What stands or sits on its top (engine/physics/top-loads.ts), where it is not what its preset is for; absent: that. */
  onTop?: import('../engine/physics/top-loads').TopLoadKey | undefined;
  /** Specified finished assembly thicknesses (cm); absent uses selected stock or legacy construction. */
  frontThickness?: number | undefined;
  worktopThickness?: number | undefined;
  /** The kind of its hob (kitchen/hob-kinds.ts), on a hob and on a cabinet with one built in; absent: induction. */
  hobKind?: import('../kitchen/hob-kinds').HobKind | undefined;
  /** Installed fixed strip beside the perpendicular return, inside the overall corner cabinet width (cm). */
  cornerStrip?: number | undefined;
  /** Attached left and right finish panel thicknesses (cm); default 0 (none). */
  leftPanelThickness?: number | undefined;
  rightPanelThickness?: number | undefined;
  /** Legacy attached finish panel thickness (cm); zero/absent disables automatic panes unless per-side thickness is set. */
  endPanelThickness?: number | undefined;
  /** Existing attached end/separator boards survive joining another cabinet. */
  endPanelSides?: (-1 | 1)[] | undefined;
  /** Nominal lower fridge door height from its front bottom (cm); zero/absent uses the legacy split. */
  fridgeSplit?: number | undefined;
  /** Purchased plinth grille outer dimensions (cm), not a manufacturer cut-out or free-area specification. */
  ventilationWidth?: number | undefined;
  ventilationHeight?: number | undefined;
  /** Real board selections; absent only in legacy designs. */
  materials?: import('../materials/configured-materials').ConfiguredMaterialsState | undefined;
  w: number; h: number; d: number; n: number; wt: number[];
  secs: EditorItem[][]; dividers: EditorDivider[];
  /** The bays with no floor board, by their place from the left (0 first), in order: open down to the room's floor, as a
   * desk's knee space is (open-floor.ts); absent: every bay has its floor board. */
  openFloors?: number[] | undefined;
  /** Its filler strips against the walls beside it and the ceiling, each as wide as the gap it closes, centimetres
   * (wall-strips.ts); absent: none. */
  wallStrips?: import('./wall-strips').WallStrips | undefined;
  /** How much wider those at the side walls are cut where the wall behind it was measured at three heights, as the room now
   * stands, centimetres; absent: as usual. */
  stripsWider?: import('./wall-strips').StripsWider | undefined;
  /** The room's skirting board behind it that its sides are cut round, as it now stands (skirting-cut.ts); absent: none. */
  skirtingCut?: import('./skirting-cut').SkirtingCut | undefined;
  /** The sections with a cable hole, and the board each is in (cable-hole.ts); absent: none. */
  cableHoles?: CableHole[] | undefined;
  fin: 'Oak' | 'White' | 'Walnut' | 'Graphite' | 'Sage'; doors: 'none' | 'hinged' | 'glass';
  /** Front style, overlay, reveal and per-opening settings (domain/wardrobe/front-styles); absent is slab, full overlay, 2 mm. */
  fronts?: import('./front-styles').DesignFronts | undefined;
  /** Which side single-leaf doors hinge on across the cabinet; absent means outward (each leaf hinged nearer the cabinet's end, or left for a single kitchen door). */
  doorHang?: 'left' | 'right' | undefined;
  profile: EditorProfile; proposal: EditorLayout['proposal']; reachLine?: boolean | undefined;
  /** Who uses it, where that is not the person the home is for (ergonomics/piece-users.ts); the profile's reach and seated
   * reach are written from it (max-reach.ts). */
  usedBy?: import('../ergonomics/piece-users').PieceUser | undefined;
  /** Built-in skeleton; absent means the regular rectangular wardrobe. */
  shape?: WardrobeShape | undefined;
  /** Its rounded carcass corners (shape/piece-corners.ts); absent: every corner square. */
  corners?: import('./shape/piece-corners').PieceCorners | undefined;
  /** What kind of furniture this is (domain/furniture). Absent: a wardrobe, as in every older project. */
  product?: 'kitchen' | undefined;
  /** Kitchen cabinets: which unit (base, wall or tall). */
  unit?: KitchenUnitKey | undefined;
  /** Kitchen cabinets of a business's own unit type (B73): its id (`b:<business>:<id>`), based on `unit`. Only a name or
   * code reads it (`unitTypeOf`); everything that builds, fits or checks the piece reads `unit`. */
  unitType?: string | undefined;
  /** Furniture preset supplying the fitting and inventory context: a platform preset's id, or a business's own
   * (`b:<business>:<id>`, B63). */
  piecePreset?: string | undefined;
}
