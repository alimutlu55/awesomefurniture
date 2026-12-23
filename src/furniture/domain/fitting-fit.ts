import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { setShortfall } from './wardrobe/fitting-sets';
import { FITTINGS, KITCHEN_MENU_KINDS, MENU_KINDS, fitting, hasTrait, suits, type FittingDef, type FittingKind } from '../../design/domain/wardrobe/fittings';
import { carriesWorktop, hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { piecePreset } from './piece-presets';
import { sectionWidths } from './wardrobe/shape/wardrobe-shape';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * Whether a fitting goes in a piece (D4: fit rules, not product). One rule for every kind of piece, read from the fitting's
 * `fits` (fittings.ts): the opening's width (the least, and the most where it is made in set widths), the piece's depth,
 * for one bought in fixed sizes the set there is for that opening (wardrobe/fitting-sets.ts),
 * how the piece must stand (a sink or a hob under a worktop it sits in, a hood in a piece hung on a wall), and whether a
 * built-in appliance can show its own front (never behind a wardrobe's doors). What the
 * piece is called decides what Add fitting offers (addKinds): what goes inside a piece of its kind. Centimetres.
 */
export type FitDesign = Pick<EditorDesign, 'w' | 'h' | 'd' | 'n' | 'wt' | 'shape' | 'secs' | 'unit' | 'product' | 'piecePreset' | 'construction' | 'stands'>;
export type Fit = { readonly ok: true } | { readonly ok: false; readonly reason: string };
const YES: Fit = { ok: true };
const no = (reason: string): Fit => ({ ok: false, reason });
const cm = (n: number) => `${Math.round(n * 10) / 10} cm`;

/** How the piece stands, as a fitting's `fits.stands` asks: under a worktop it carries, hung on a wall. */
function standing(design: Pick<FitDesign, 'unit' | 'stands'>) {
  return { worktop: carriesWorktop(design), hung: hangsOnWall(design) };
}

/** Why fitting `kind` cannot go in bay `bay` of the piece (its whole width; `width` when a narrower opening is meant), or
 * that it can. */
export function fittingFit(studioCtx: StudioContext, design: FitDesign, kind: string, bay = 0, width?: number): Fit {
  const def = fitting(kind);
  if (!def) return no('Not a fitting');
  const fits = def.fits, stands = standing(design);
  if (fits.stands === 'worktop' && !stands.worktop) return no('Needs a worktop over it');
  if (fits.stands === 'hung' && !stands.hung) return no('Needs a cabinet hung on the wall');
  // A built-in appliance shows its own front in the piece's face: a piece whose doors stand in front of its fittings
  // (fittingFronts 'inner', a wardrobe's) would cover it.
  if (fits.ownFront && furnitureTraits(design).fittingFronts !== 'overlay') return no('Needs its own front, not a door over it');
  const wide = width ?? sectionWidths(studioCtx, design as EditorDesign)[bay] ?? design.w;
  if (wide < fits.minWidth - .01) return no(`Needs ${cm(fits.minWidth)} of width`);
  if (fits.maxWidth !== undefined && wide > fits.maxWidth + .01) return no(`Made up to ${cm(fits.maxWidth)} wide`);
  if (design.d < fits.minDepth - .01) return no(`Needs ${cm(fits.minDepth)} of depth`);
  // Made in set sizes with nothing between them (waste bins): the opening is one of theirs, and deep enough for its set.
  const set = setShortfall(studioCtx, design, kind, wide);
  if (set) return no(set.what === 'depth' ? `Needs ${cm(set.need)} of depth` : `Needs a width up to ${cm(set.under)}, or from ${cm(set.over)}`);
  return YES;
}
/** Whether fitting `kind` goes in the piece at all: in some bay of it. */
export const fitsPiece = (studioCtx: StudioContext, design: FitDesign, kind: string): boolean =>
  Array.from({ length: Math.max(1, design.n) }, (_, bay) => bay).some(bay => fittingFit(studioCtx, design, kind, bay).ok);

/** What suits a piece first in Add item: its storage preset's fittings in their order, else its kind's (a kitchen unit's
 * kitchen fittings, a wardrobe's own). */
export function suitedKinds(studioCtx: StudioContext, design: FitDesign): readonly FittingKind[] {
  const preset = piecePreset(studioCtx, design.piecePreset);
  if (preset) return preset.fittings;
  const kitchen = furnitureTraits(design).fittingFronts === 'overlay';
  return (kitchen ? KITCHEN_MENU_KINDS : MENU_KINDS).filter(k => suits(k, kitchen ? 'kitchen' : 'wardrobe'));
}

/** Whether a fitting is fitted inside a piece, so Add fitting offers it: not an appliance, which makes a unit what it is (an
 * oven housing, a dishwasher, a sink or hob set in the worktop: chosen as the cabinet), nor a front of its own (a lift-up
 * flap, a filler cover: Fronts). A pull-out's front comes out with it, so a pull-out goes inside. */
export const goesInside = (kind: string): boolean => !hasTrait(kind, 'appliance') && (!hasTrait(kind, 'front') || hasTrait(kind, 'pullout'));

/** Add fitting's kinds for the piece, in order: what goes inside a piece of its kind (its preset's list, its kind's fittings).
 * Nothing from another kind of furniture: a kitchen unit takes no wardrobe rail, a wardrobe no kitchen pull-out. */
export function addKinds(studioCtx: StudioContext, design: FitDesign): { readonly kind: FittingKind; readonly more: boolean }[] {
  return suitedKinds(studioCtx, design).filter(goesInside).map(kind => ({ kind, more: false }));
}

/** Every kind a fitting could be (the fitting registry), for walking every entry. */
export const FIT_KINDS = (FITTINGS as readonly FittingDef[]).map(f => f.key as FittingKind);
