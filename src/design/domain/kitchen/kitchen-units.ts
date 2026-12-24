
/**
 * Kitchen units: the modular boxes a kitchen is built from. Base units stand on the floor under a
 * shared worktop and plinth; wall units hang above the worktop; tall units stand from floor to top.
 *
 * THIS IS THE ONLY PLACE THAT DEFINES A KITCHEN UNIT. The Cabinets add panel, the size limits, the
 * saved-project format and what a new or duplicated unit holds all come from this list.
 *
 * Centimetres. `h` is the carcass height with its plinth (wall units: their light rail); the worktop
 * sits on top of base units and is not part of `h`.
 */
import type { HeightFor } from '../ergonomics/working-heights';
import { hasTrait } from '../wardrobe/fittings';
import type { FurnitureCategoryId } from '../furniture/furniture-taxonomy';
import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';

/** What is let into a worktop, placed, moved and sized by itself, with no cabinet. What each asks of the worktop and takes of
 * the cabinet under it: layout/domain/kitchen/worktop-cutouts.ts. */
export type WorktopFixture = 'sink' | 'hob';

export interface KitchenUnitDef {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  /** Where the catalogue files it, and what is made from it unless that says otherwise (furniture-taxonomy.ts). */
  readonly category: FurnitureCategoryId;
  readonly w: number;
  readonly h: number;
  readonly d: number;
  /** Height of the unit's underside above the floor. */
  readonly elevation: number;
  readonly sizes: { readonly w: readonly [number, number]; readonly h: readonly [number, number]; readonly d: readonly [number, number] };
  /** It stands under the worktop that runs along neighbouring base units. */
  readonly worktop: boolean;
  /** What its height is checked for (engine/rules/comfort-heights.ts): the top of the worktop on it. */
  readonly heightFor?: HeightFor;
  /** It stands on a plinth that runs along neighbouring units on the floor. */
  readonly plinth: boolean;
  /** What is let into a worktop, or a shelf on the wall: placed, moved and sized by itself, with no cabinet. */
  readonly fixture?: WorktopFixture | 'shelf';
  /** A solid installation component, with no carcass or storage bays. */
  readonly installation?: 'filler' | 'end-panel';
  /** What a new unit holds, and what replaces an appliance when a unit is duplicated: [kind, height][]. */
  readonly storage: readonly (readonly [string, number])[];
}

export const KITCHEN_UNITS = [
  { key: 'base', name: 'Base cabinet', description: 'Stands on the floor under the worktop', category: 'kitchen-base', w: 60, h: 86, d: 58, elevation: 0,
    sizes: { w: [15, 150], h: [70, 110], d: [30, 80] }, worktop: true, heightFor: 'worktop', plinth: true, storage: [] },
  { key: 'upper', name: 'Wall cabinet', description: 'Hangs on the wall above the worktop', category: 'kitchen-wall', w: 60, h: 70, d: 35, elevation: 142,
    sizes: { w: [30, 150], h: [35, 130], d: [25, 70] }, worktop: false, plinth: false, storage: [] },
  { key: 'tall', name: 'Tall cabinet', description: 'Floor to top: larder, fridge or ovens', category: 'kitchen-tall', w: 60, h: 215, d: 58, elevation: 0,
    sizes: { w: [30, 100], h: [150, 270], d: [30, 80] }, worktop: false, plinth: true, storage: [] },
  { key: 'filler', name: 'Installation strip', description: 'A fixed front strip reserving its exact width along the run', category: 'kitchen-strips', w: 4, h: 86, d: 58, elevation: 0,
    sizes: { w: [.1, 30], h: [10, 300], d: [2, 90] }, worktop: true, heightFor: 'worktop', plinth: true, installation: 'filler', storage: [] },
  { key: 'end-panel', name: 'End/Separator pane', description: 'A solid full-depth end panel; width is its actual thickness', category: 'kitchen-strips', w: 1.8, h: 86, d: 58, elevation: 0,
    sizes: { w: [.1, 10], h: [10, 300], d: [2, 90] }, worktop: true, heightFor: 'worktop', plinth: false, installation: 'end-panel', storage: [] },
  // A sink or hob is placed by itself on the worktop (its underside is the worktop's top), never part of a cabinet.
  { key: 'sink-top', name: 'Sink', description: 'A sink and tap, placed on any worktop', category: 'kitchen-base', w: 80, h: 30, d: 50, elevation: 90,
    sizes: { w: [40, 200], h: [30, 30], d: [35, 70] }, worktop: false, plinth: false, fixture: 'sink', storage: [] },
  { key: 'hob-top', name: 'Hob', description: 'A hob, placed on any worktop', category: 'kitchen-base', w: 60, h: 2, d: 52, elevation: 90,
    sizes: { w: [30, 120], h: [2, 2], d: [35, 70] }, worktop: false, plinth: false, fixture: 'hob', storage: [] },
  // A shelf hangs on the wall like a wall unit: a board with no sides, doors or inside.
  { key: 'shelf', name: 'Wall shelf', description: 'An open board on the wall', category: 'kitchen-wall', w: 80, h: 3, d: 25, elevation: 142,
    sizes: { w: [30, 400], h: [2, 5], d: [15, 40] }, worktop: false, plinth: false, fixture: 'shelf', storage: [] },
] as const satisfies readonly KitchenUnitDef[];

/** A sink or hob placed on its own on a worktop (a design of that unit). */
export const isFixture = (design: { product?: string | undefined; unit?: string | undefined }) => design.product === 'kitchen' && !!kitchenUnit(design.unit).fixture;
/** Which one a piece let into a worktop is (a design of that unit); undefined for any other piece. */
export const worktopFixture = (design: { product?: string | undefined; unit?: string | undefined }): WorktopFixture | undefined => {
  const { fixture } = kitchenUnit(design.unit);
  return design.product === 'kitchen' && fixture !== 'shelf' ? fixture : undefined;
};
/** A sink or hob standing on a worktop (a design of that unit): a fixture with no boards of its own. */
export const isWorktopFixture = (design: { product?: string | undefined; unit?: string | undefined }) => worktopFixture(design) !== undefined;
/** The board stock a standalone single-board kitchen piece is cut from: front stock for fillers and visible wall
 * shelves (so they match cabinet fronts and accept visible decors), carcass stock for end panels; undefined for
 * cabinets and worktop appliances. */
export const singleBoardStock = (design: { product?: string | undefined; unit?: string | undefined }): 'front' | 'carcass' | undefined => {
  if (design.product !== 'kitchen') return undefined;
  const u = kitchenUnit(design.unit);
  if (u.installation === 'filler' || u.fixture === 'shelf') return 'front';
  if (u.installation === 'end-panel') return 'carcass';
  return undefined;
};
/** A kitchen piece built from one cut board, with no carcass interior or doors (filler, end panel, wall shelf). */
export const isSingleBoardUnit = (design: { product?: string | undefined; unit?: string | undefined }) => singleBoardStock(design) !== undefined;
/** What a piece physically is: a cabinet with an interior, a single cut board, or a worktop appliance (sink/hob). */
export type PieceForm = 'cabinet' | 'board' | 'appliance';
export const pieceForm = (design: { product?: string | undefined; unit?: string | undefined }): PieceForm =>
  isWorktopFixture(design) ? 'appliance' : isSingleBoardUnit(design) ? 'board' : 'cabinet';
/** A piece with boards cut from a stock sheet: anything but a sink or hob. Wardrobes, storage pieces, kitchen carcasses,
 * fillers, end panels and wall shelves. */
export const hasSheetParts = (design: { product?: string | undefined; unit?: string | undefined }) => pieceForm(design) !== 'appliance';
export type KitchenUnitKey = typeof KITCHEN_UNITS[number]['key'];
export const KITCHEN_UNIT_KEYS = KITCHEN_UNITS.map(u => u.key) as readonly KitchenUnitKey[];
/** A platform unit by key. No key is the first unit (a design that names none); a key nothing defines throws, never
 * a silent base unit: a business's own unit type is saved beside `unit` as `unitType` (B73), and the codec refuses an
 * unknown `unit` at load. */
/** Whether a unit of this kind hangs on a wall: above the floor, and not a sink or hob standing on the worktop. */
export const unitHangsOnWall = (unit: KitchenUnitDef): boolean => unit.elevation > 0 && (!unit.fixture || unit.fixture === 'shelf');
export function kitchenUnit(key: string | undefined): KitchenUnitDef {
  if (key === undefined) return KITCHEN_UNITS[0];
  const found = (KITCHEN_UNITS as readonly KitchenUnitDef[]).find(u => u.key === key);
  if (!found) throw new Error(`Unknown kitchen unit: ${key}`);
  return found;
}

/** Whether a piece stands under the worktop that runs along its run (a design of that unit). */
export const carriesWorktop = (design: { product?: string | undefined; unit?: string | undefined }) => design.product === 'kitchen' && kitchenUnit(design.unit).worktop;

/** Worktop thickness and its overhang at the front. The plinth's setback is a parameter (plinthSetbackOf). */
export const WORKTOP = { thickness: 4, overhang: 2 } as const;

export const installationKind = (design: { product?: string | undefined; unit?: string | undefined }) =>
  design.product === 'kitchen' ? kitchenUnit(design.unit).installation : undefined;

/** Whether a kitchen unit holds only a fixed filler or corner cover panel, so it can narrow down to 5 cm. */
export const isCoverUnit = (design: { readonly product?: EditorDesign['product']; readonly n?: number | undefined; readonly secs?: readonly (readonly EditorItem[])[] | undefined }) =>
  design.product === 'kitchen' && (design.secs?.[0]?.length ?? 0) > 0 && (design.secs ?? []).slice(0, design.n ?? 1).every(s => s.length > 0 && s.every(it => hasTrait(it.k, 'filler')));
