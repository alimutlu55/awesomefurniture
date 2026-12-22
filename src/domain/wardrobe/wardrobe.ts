import type { CableBoard } from './cable-hole';
import type { EditorItem, EditorDivider, EditorLayout } from './editor-design';
import type { Dimensions, Vector3 } from '../geometry/types';
import type { WardrobeShape } from './shape/wardrobe-shape';
import type { Needs } from './possessions';
import type { Purpose } from './purposes';
import type { FittingKind } from './fittings';
import type { KitchenUnitKey } from '../kitchen/kitchen-units';

/** Fitting kinds come from the fittings registry (fittings.ts). */
export type ItemKind = FittingKind;

export type StoragePurpose = Purpose;

export interface WardrobeItem {
  readonly editorItem?: EditorItem | undefined;
  readonly id: string;
  readonly kind: ItemKind;
  readonly purpose: StoragePurpose;
  readonly width: number;
  readonly height: number;
  /** Coordinates relative to the section's internal bottom-left corner. */
  readonly x: number;
  readonly y: number;
  readonly frontFacing: boolean;
  readonly boxes: number | null;
}

export interface Divider {
  readonly editorDivider?: EditorDivider | undefined;
  readonly id: string;
  readonly orientation: 'horizontal' | 'vertical';
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly thickness: number;
}

export interface Section {
  readonly id: string;
  readonly width: number;
  /** The section has no floor board: it is open down to the room's floor (open-floor.ts). Absent: it has one. */
  readonly openFloor?: true | undefined;
  /** The boards of the section with a cable hole (cable-hole.ts). Absent: none. */
  readonly cableHoles?: readonly CableBoard[] | undefined;
  readonly items: readonly WardrobeItem[];
  readonly dividers: readonly Divider[];
}

export interface WardrobePreferences {
  readonly boxWidth?: number | undefined;
  readonly boxHeight?: number | undefined;
  readonly boxDepth?: number | undefined;
  readonly composition?: 'balanced' | 'storage' | undefined;
  /** Possessions added after the first release are optional so older projects still open. */
  readonly needs: Needs;
  readonly reach: number;
  readonly longDrop: number;
  readonly upper: 'none' | 'auto' | 'more' | 'fill';
  readonly drawers: 'none' | 'auto' | 'more';
  readonly allowLift: boolean;
  readonly density: 'compact' | 'comfort' | 'spacious';
  readonly growth: number;
  readonly jackets: number;
  readonly coats: number;
  readonly accessible: boolean;
  readonly budget: number;
}

export interface Wardrobe {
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
  /** What stands or sits on its top (engine/physics/top-loads.ts); absent: what its preset is for. */
  onTop?: import('../engine/physics/top-loads').TopLoadKey | undefined;
  /** The filler strips that close the gap beside a wall or under the ceiling, each as wide as its gap in centimetres
   * (wall-strips.ts); absent: none. */
  wallStrips?: import('./wall-strips').WallStrips | undefined;
  /** How much wider those at the side walls are cut where the wall behind was measured at three heights, centimetres; absent: as usual. */
  stripsWider?: import('./wall-strips').StripsWider | undefined;
  /** The skirting board behind it that its sides are cut round (skirting-cut.ts); absent: none. */
  skirtingCut?: import('./skirting-cut').SkirtingCut | undefined;
  /** Its doors were hung reading every upright, one standing on a drawer or stopping short too (fronts-kept.ts). Saved only
   * where that makes a difference; without it such a piece was saved before, and its doors are carried over. */
  dividersPartDoors?: true | undefined;
  /** Specified finished assembly thicknesses (cm); absent uses selected stock or legacy construction. */
  frontThickness?: number | undefined;
  worktopThickness?: number | undefined;
  /** The kind of its hob (kitchen/hob-kinds.ts); absent: induction. */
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
  readonly editorLayout?: EditorLayout | undefined;
  readonly id: string;
  readonly name: string;
  readonly dimensions: Dimensions;
  readonly position: Vector3;
  readonly rotation: number;
  readonly finish: 'Oak' | 'White' | 'Walnut' | 'Graphite' | 'Sage';
  readonly doors: 'none' | 'solid' | 'glass';
  /** Front style, overlay, reveal and per-opening settings; absent is the default (domain/wardrobe/front-styles). */
  readonly fronts?: import('./front-styles').DesignFronts | undefined;
  readonly sections: readonly Section[];
  readonly preferences: WardrobePreferences;
  /** Who uses it, where that is not the person the home is for (ergonomics/piece-users.ts). */
  readonly usedBy?: import('../ergonomics/piece-users').PieceUser | undefined;
  /** Built-in skeleton; absent for regular rectangular wardrobes (and older projects). */
  readonly shape?: WardrobeShape | undefined;
  /** Its rounded carcass corners (shape/piece-corners.ts); absent: square. */
  readonly corners?: import('./shape/piece-corners').PieceCorners | undefined;
  /** What kind of furniture this is (domain/furniture). Absent: a wardrobe, as in every older project. */
  readonly product?: 'kitchen' | undefined;
  /** Kitchen cabinets: which unit (base, wall or tall). */
  readonly unit?: KitchenUnitKey | undefined;
  /** A business's own kitchen unit type, based on `unit` (B73). */
  readonly unitType?: string | undefined;
  readonly piecePreset?: string | undefined;
}
