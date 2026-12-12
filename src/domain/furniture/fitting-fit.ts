import type { EditorDesign } from '../wardrobe/editor-design';
import { FITTINGS, KITCHEN_MENU_KINDS, MENU_KINDS, fitting, suits, type FittingDef, type FittingKind } from '../wardrobe/fittings';
import { kitchenUnit } from '../kitchen/kitchen-units';
import { hangsOnWall } from './piece-stand';
import { piecePreset } from './piece-presets';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import { furnitureModule } from './furniture';

/**
 * Whether a fitting goes in a piece (D4: fit rules, not product). One rule for every kind of piece, read from the fitting's
 * `fits` (fittings.ts): the opening's width (the least, and the most where it is made in set widths), the piece's depth,
 * how the piece must stand (a sink or a hob under a worktop it sits in, a hood in a piece hung on a wall), and whether a
 * built-in appliance can show its own front (never behind a wardrobe's doors). What the
 * piece is called only orders Add item (addKinds): first what suits it (its preset's list, its kind's fittings), then
 * everything else that fits, under More. Centimetres.
 */
export type FitDesign = Pick<EditorDesign, 'w' | 'h' | 'd' | 'n' | 'wt' | 'shape' | 'secs' | 'unit' | 'product' | 'piecePreset' | 'construction' | 'stands'>;
export type Fit = { readonly ok: true } | { readonly ok: false; readonly reason: string };
const YES: Fit = { ok: true };
const no = (reason: string): Fit => ({ ok: false, reason });
const cm = (n: number) => `${Math.round(n * 10) / 10} cm`;

/** How the piece stands, as a fitting's `fits.stands` asks: under a worktop it carries, hung on a wall. */
function standing(design: Pick<FitDesign, 'unit' | 'stands'>) {
  const unit = design.unit === undefined ? undefined : kitchenUnit(design.unit);
  return { worktop: !!unit?.worktop, hung: hangsOnWall(design) };
}

/** Why fitting `kind` cannot go in bay `bay` of the piece (its whole width; `width` when a narrower opening is meant), or
 * that it can. */
export function fittingFit(design: FitDesign, kind: string, bay = 0, width?: number): Fit {
  const def = fitting(kind);
  if (!def) return no('Not a fitting');
  const fits = def.fits, stands = standing(design);
  if (fits.stands === 'worktop' && !stands.worktop) return no('Needs a worktop over it');
  if (fits.stands === 'hung' && !stands.hung) return no('Needs a cabinet hung on the wall');
  // A built-in appliance shows its own front in the piece's face: a piece whose doors stand in front of its fittings
  // (fittingFronts 'inner', a wardrobe's) would cover it.
  if (fits.ownFront && furnitureModule(design).fittingFronts !== 'overlay') return no('Needs its own front, not a door over it');
  const wide = width ?? sectionWidths(design as EditorDesign)[bay] ?? design.w;
  if (wide < fits.minWidth - .01) return no(`Needs ${cm(fits.minWidth)} of width`);
  if (fits.maxWidth !== undefined && wide > fits.maxWidth + .01) return no(`Made up to ${cm(fits.maxWidth)} wide`);
  if (design.d < fits.minDepth - .01) return no(`Needs ${cm(fits.minDepth)} of depth`);
  return YES;
}
/** Whether fitting `kind` goes in the piece at all: in some bay of it. */
export const fitsPiece = (design: FitDesign, kind: string): boolean =>
  Array.from({ length: Math.max(1, design.n) }, (_, bay) => bay).some(bay => fittingFit(design, kind, bay).ok);

/** What suits a piece first in Add item: its storage preset's fittings in their order, else its kind's (a kitchen unit's
 * kitchen fittings, a wardrobe's own). */
export function suitedKinds(design: FitDesign): readonly FittingKind[] {
  const preset = piecePreset(design.piecePreset);
  if (preset) return preset.fittings;
  const kitchen = furnitureModule(design).fittingFronts === 'overlay';
  return (kitchen ? KITCHEN_MENU_KINDS : MENU_KINDS).filter(k => suits(k, kitchen ? 'kitchen' : 'wardrobe'));
}

/** Add item's kinds for the piece, in order: what suits it, then (`more`) every other kind Add item offers that fits it. */
export function addKinds(design: FitDesign): { readonly kind: FittingKind; readonly more: boolean }[] {
  const first = suitedKinds(design), kitchen = furnitureModule(design).fittingFronts === 'overlay';
  const others = (kitchen ? KITCHEN_MENU_KINDS : MENU_KINDS).filter(k => !first.includes(k) && fitsPiece(design, k));
  return [...first.map(kind => ({ kind, more: false })), ...others.map(kind => ({ kind, more: true }))];
}

/** Every kind a fitting could be (the fitting registry), for walking every entry. */
export const FIT_KINDS = (FITTINGS as readonly FittingDef[]).map(f => f.key as FittingKind);
