import { KITCHEN_UNITS, kitchenUnit, type KitchenUnitDef } from '../kitchen/kitchen-units';
import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../wardrobe/cabinet-limits';
import { MIN_FITTED_HEIGHT } from '../wardrobe/cabinet-size-limits';
import { MAX_OUTER_HEIGHT } from '../wardrobe/shape/wardrobe-shape';

/**
 * The kinds of piece whose outer sizes a workshop chooses (B15): a wardrobe, and each kitchen cabinet unit (a
 * `KITCHEN_UNITS` entry that is neither a fixture nor an installation). Asked from the registries, never listed: a new
 * cabinet unit is a new size kind with its own six limit parameters (furniture/size-limit-parameters.ts). Storage pieces
 * (`piecePreset`), fillers, end panels, sinks, hobs and wall shelves have none: they keep their own sizes.
 * Imports only the registries and constants it reads: no parameter, no catalog.
 */

export type SizeAxis = 'w' | 'h' | 'd';
export const SIZE_AXES = ['w', 'h', 'd'] as const satisfies readonly SizeAxis[];
export type SizeSide = 'min' | 'max';
export type SizeRanges = { readonly [A in SizeAxis]: readonly [number, number] };

/** `cargo-tall` → `cargoTall`. */
export type CamelCase<S extends string> = S extends `${infer Head}-${infer Tail}` ? `${Head}${Capitalize<CamelCase<Tail>>}` : S;
export const camelCase = <S extends string>(key: S) => key.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()) as CamelCase<S>;

/** A kitchen unit a workshop sizes: neither a fixture nor an installation. */
type CabinetUnit = Exclude<typeof KITCHEN_UNITS[number], { readonly fixture: string } | { readonly installation: string }>;
export type SizeKindKey = 'wardrobe' | `${CabinetUnit['key']}Unit`;

export interface SizeKind<Key extends SizeKindKey = SizeKindKey> {
  readonly key: Key;
  /** 'Wardrobe', or the unit's own name. */
  readonly name: string;
  /** The widest range of the kind, in centimetres: what a piece of it can be on the platform. */
  readonly platform: SizeRanges;
  /** The kitchen unit it stands for; none for the wardrobe. */
  readonly unit?: string;
}

const isCabinetUnit = (unit: KitchenUnitDef): boolean => !unit.fixture && !unit.installation;

const WARDROBE_KIND: SizeKind<'wardrobe'> = {
  key: 'wardrobe', name: 'Wardrobe',
  platform: { w: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH], h: [MIN_FITTED_HEIGHT, MAX_OUTER_HEIGHT], d: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH] },
};

/** Every size kind: the wardrobe first, then the kitchen cabinet units in `KITCHEN_UNITS` order. */
export const SIZE_KINDS: readonly SizeKind[] = [
  WARDROBE_KIND,
  ...(KITCHEN_UNITS as readonly KitchenUnitDef[]).filter(isCabinetUnit).map((unit): SizeKind => ({
    key: `${unit.key}Unit` as SizeKindKey, name: unit.name, platform: unit.sizes, unit: unit.key,
  })),
];

export const sizeKind = (key: string): SizeKind | undefined => SIZE_KINDS.find(kind => kind.key === key);

/** The narrowest design these readers depend on. */
export interface SizeKindDesign {
  readonly product?: string | undefined;
  readonly unit?: string | undefined;
  readonly piecePreset?: string | undefined;
}

/** A piece's size kind: a kitchen design's cabinet unit, a wardrobe that is not a storage piece; else none. */
export function sizeKindOf(design: SizeKindDesign): SizeKind | undefined {
  if (design.product === 'kitchen') return SIZE_KINDS.find(kind => kind.unit === kitchenUnit(design.unit).key);
  if (design.product !== undefined && design.product !== 'wardrobe') return undefined;
  return design.piecePreset ? undefined : WARDROBE_KIND;
}
