import { validFittingHeightsMm, type Construction } from '../../../design/domain/make/make-construction';
import { fitting, hasHeightSettings, type FittingKind } from '../../../design/domain/wardrobe/fittings';

/**
 * Each fitting kind's lowest and highest height on one piece (B50): what the piece saved (`fittingHeightsMm` on its
 * `Construction`, whole millimetres), else the fitting entry's. One source for the wardrobe rules, Add item, resize, the
 * inspector, kitchen fit, Sketch and the generated parameters (make/fitting-size-parameters.ts). Answers in centimetres.
 * Kept free of the parameter registry: `sizes.js` and `kitchen-fit.ts` read it, and the registry reaches them.
 */

/** The narrowest design these readers depend on. */
export interface FittingSizeDesign {
  readonly construction?: Partial<Construction> | undefined;
  /** A kitchen unit's own kind: its fittings take the entry's kitchen heights where it gives them. */
  readonly unit?: string | undefined;
}
export type HeightSide = 'min' | 'max';

/** The entry's lowest and highest height on this piece: in a kitchen unit its kitchen heights where it gives them (a
 * drawer's 10–40 cm), else its own. Centimetres. */
const entryHeights = (kind: string, d?: FittingSizeDesign): { readonly min: number; readonly max: number; readonly height: number } => {
  const def = fitting(kind)!, kitchen = d?.unit !== undefined ? def.kitchen?.heights : undefined;
  return kitchen ? { min: kitchen.min, max: kitchen.max, height: kitchen.height ?? def.height } : def;
};
/** The entry's lowest or highest height on this piece, in millimetres: a height parameter's value when the piece saves none. */
export const fittingHeightFallbackMm = (kind: FittingKind, side: HeightSide, d?: FittingSizeDesign): number => entryHeights(kind, d)[side] * 10;

/** A kind's saved height on one side, in millimetres; undefined when the piece saves none (or the kind has no settings). */
export function savedFittingHeightMm(d: FittingSizeDesign, kind: string, side: HeightSide): number | undefined {
  if (!hasHeightSettings(kind)) return undefined;
  return validFittingHeightsMm(d.construction?.fittingHeightsMm)?.[kind as FittingKind]?.[side];
}

/** A kind's lowest and highest height on this piece: saved, else the entry's. A kind without height settings always
 * reads its entry. Centimetres. */
export function fittingHeightsOf(d: FittingSizeDesign, kind: string): { readonly min: number; readonly max: number } {
  const def = entryHeights(kind, d);
  const min = savedFittingHeightMm(d, kind, 'min'), max = savedFittingHeightMm(d, kind, 'max');
  return { min: min === undefined ? def.min : min / 10, max: max === undefined ? def.max : max / 10 };
}
export const fittingMinHeightOf = (d: FittingSizeDesign, kind: string): number => fittingHeightsOf(d, kind).min;
export const fittingMaxHeightOf = (d: FittingSizeDesign, kind: string): number => fittingHeightsOf(d, kind).max;
/** The height a new fitting of `kind` takes when there is room: its entry's usual height inside the piece's lowest (or
 * `least`, where a rule asks more) and highest. The one clamp for Add item, Sketch and kitchen fit. Centimetres. */
export function fittingUsualHeightOf(d: FittingSizeDesign, kind: string, least?: number): number {
  const { min, max } = fittingHeightsOf(d, kind);
  return Math.min(Math.max(entryHeights(kind, d).height, least ?? min), max);
}
