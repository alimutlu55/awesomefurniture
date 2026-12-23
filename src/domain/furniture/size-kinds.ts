import { KITCHEN_UNITS, kitchenUnit, type KitchenUnitDef } from '../kitchen/kitchen-units';
import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../wardrobe/cabinet-limits';
import { MIN_FITTED_HEIGHT, resizeHeightMinimum } from '../wardrobe/cabinet-size-limits';
import { MAX_OUTER_HEIGHT, type ShapedDesign } from '../wardrobe/shape/wardrobe-shape';
import { basePresetOf, PIECE_PRESETS, piecePreset, type PiecePreset, type PiecePresetId } from './piece-presets';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The kinds of piece whose outer sizes a workshop chooses (B15, B53): a wardrobe, each kitchen cabinet unit (a
 * `KITCHEN_UNITS` entry that is neither a fixture nor an installation) and each storage piece (`PIECE_PRESETS`). Asked
 * from the registries, never listed: a new cabinet unit or storage preset is a new size kind with its own six limits
 * (furniture/size-limit-parameters.ts) and three starting sizes (furniture/starting-size-parameters.ts). Fillers, end
 * panels, sinks, hobs and wall shelves have none: they keep their own sizes.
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
export type SizeKindKey = 'wardrobe' | `${CabinetUnit['key']}Unit` | `${CamelCase<PiecePresetId>}Piece`;

export interface SizeKind<Key extends SizeKindKey = SizeKindKey> {
  readonly key: Key;
  /** 'Wardrobe', or the unit's or preset's own name. */
  readonly name: string;
  /** The widest range of the kind, in centimetres: what a piece of it can be on the platform. */
  readonly platform: SizeRanges;
  /** The kitchen unit it stands for; none for the wardrobe or a storage piece. */
  readonly unit?: string;
  /** The storage piece (piece-presets.ts) it stands for; none for the wardrobe or a kitchen unit. */
  readonly preset?: PiecePresetId;
}

const isCabinetUnit = (unit: KitchenUnitDef): boolean => !unit.fixture && !unit.installation;

const WARDROBE_KIND: SizeKind<'wardrobe'> = {
  key: 'wardrobe', name: 'Wardrobe',
  platform: { w: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH], h: [MIN_FITTED_HEIGHT, MAX_OUTER_HEIGHT], d: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH] },
};

/** A storage piece's platform is the wardrobe's, except that it may be as low as it is made (a 50 cm TV unit), or lower
 * where its preset says so (a bench's seat). */
const storageKind = (preset: PiecePreset & { readonly id: PiecePresetId }): SizeKind => ({
  key: `${camelCase(preset.id)}Piece`, name: preset.name, preset: preset.id,
  platform: { ...WARDROBE_KIND.platform, h: [Math.min(MIN_FITTED_HEIGHT, preset.leastHeight ?? preset.size.h), MAX_OUTER_HEIGHT] },
});

/** Every size kind: the wardrobe first, then the kitchen cabinet units in `KITCHEN_UNITS` order, then the storage pieces
 * in `PIECE_PRESETS` order. */
export const SIZE_KINDS: readonly SizeKind[] = [
  WARDROBE_KIND,
  ...(KITCHEN_UNITS as readonly KitchenUnitDef[]).filter(isCabinetUnit).map((unit): SizeKind => ({
    key: `${unit.key}Unit` as SizeKindKey, name: unit.name, platform: unit.sizes, unit: unit.key,
  })),
  ...PIECE_PRESETS.map(storageKind),
];

export const sizeKind = (key: string): SizeKind | undefined => SIZE_KINDS.find(kind => kind.key === key);

/** The size kind of a platform storage preset (B53); an own preset is sized through its base's (`basePresetOf`, B63). */
/** The kinds by preset and by kitchen unit: every parameter asks for its piece's kind, over every new piece (B91's checks). */
const BY_PRESET = new Map(SIZE_KINDS.filter(kind => kind.preset).map(kind => [kind.preset, kind] as const));
const BY_UNIT = new Map(SIZE_KINDS.filter(kind => kind.unit).map(kind => [kind.unit, kind] as const));
export const storageKindOf = (preset: PiecePresetId): SizeKind | undefined => BY_PRESET.get(preset);

/** What any storage piece can be on the platform (cm): the widest of the storage kinds' ranges, for the fields of a
 * business's own preset; its base's kind then holds it to that kind's own range (furniture-collections.ts). */
export const STORAGE_PLATFORM: SizeRanges = (() => {
  const ranges = SIZE_KINDS.filter(kind => kind.preset).map(kind => kind.platform);
  const widest = (axis: SizeAxis): readonly [number, number] =>
    [Math.min(...ranges.map(range => range[axis][0])), Math.max(...ranges.map(range => range[axis][1]))];
  return { w: widest('w'), h: widest('h'), d: widest('d') };
})();

/** The narrowest design these readers depend on. */
export interface SizeKindDesign {
  readonly product?: string | undefined;
  readonly unit?: string | undefined;
  readonly piecePreset?: string | undefined;
}

/** A piece's size kind: a kitchen design's cabinet unit, a storage piece's preset (a business's own preset: the one it
 * is based on, B63), a wardrobe; else none (an unknown preset). */
export function sizeKindOf(studioCtx: StudioContext, design: SizeKindDesign): SizeKind | undefined {
  if (design.product === 'kitchen') return BY_UNIT.get(kitchenUnit(design.unit).key);
  if (design.product !== undefined && design.product !== 'wardrobe') return undefined;
  if (!design.piecePreset) return WARDROBE_KIND;
  const preset = piecePreset(studioCtx, design.piecePreset);
  return preset && storageKindOf(basePresetOf(preset));
}

const OF_KIND = new WeakMap<SizeKind, (design: SizeKindDesign, studioCtx: StudioContext) => boolean>();
/** Whether a piece is of a size kind, as a parameter asks it (`appliesTo`). One function for each kind, whichever of its
 * dozen parameters has it: the first new piece they apply to is then looked for once for all of them (catalog/new-designs.ts). */
export function appliesToKind(kind: SizeKind) {
  const known = OF_KIND.get(kind) ?? ((design: SizeKindDesign, studioCtx: StudioContext) => sizeKindOf(studioCtx, design)?.key === kind.key);
  OF_KIND.set(kind, known);
  return known;
}

/** The lowest height a wardrobe or storage piece of `kind` may be resized to (cm): `resizeHeightMinimum`, except that a
 * storage piece's kind may start lower than `MIN_FITTED_HEIGHT` (B53). A storage piece taller than 180 cm keeps 180. */
export function lowestHeightOf(kind: SizeKind, design: ShapedDesign): number {
  const lowest = resizeHeightMinimum(design);
  return kind.preset && lowest === MIN_FITTED_HEIGHT ? kind.platform.h[0] : lowest;
}
