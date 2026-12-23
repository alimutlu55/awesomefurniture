import { FITTINGS, fitting, hasTrait, suits, type FittingDef } from '../../../design/domain/wardrobe/fittings';
import { kitchenUnit, unitHangsOnWall } from '../../../design/domain/kitchen/kitchen-units';
import { madeWidths } from '../wardrobe/fitting-sets';
import { fittingHeightsOf, fittingUsualHeightOf, type FittingSizeDesign } from '../wardrobe/fitting-size-values';
import type { KitchenUnitKey } from '../../../design/domain/kitchen/kitchen-units';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { wardrobePanelThickness, type PanelStockDesign } from '../wardrobe/carcass';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * How a fitting fills a kitchen unit. A kitchen unit is closed by its fronts from its bottom board to its top board:
 * fronts meet with only their reveal, never a strip of open carcass between them. So a fitting added to a unit takes its
 * own height but grows into a leftover too low for anything else the unit can hold, and a fitting that is the unit's
 * whole front (a sink cupboard, dishwasher, under-counter fridge, corner or cargo pull-out in a base unit: the fittings
 * registry's `kitchen.whole`) takes all of it, with nothing stacked on it.
 *
 * Centimetres. Pure: the geometry (free height, inside height) is passed in; each fitting's heights are the piece's own
 * (wardrobe/fitting-size-values.ts).
 */
/** What these rules read of a kitchen unit: which unit it is, and its saved fitting heights. */
export interface KitchenFitDesign extends FittingSizeDesign {
  readonly unit?: KitchenUnitKey | undefined;
}
const unitOf = (design: KitchenFitDesign): KitchenUnitKey => design.unit ?? 'base';
const DEFS = FITTINGS as readonly FittingDef[];
/** The kitchen fittings a unit of this kind can hold as it is made (fitting-fit.ts's rules over the unit's own depth and
 * how it stands). */
const allowedIn = (key: KitchenUnitKey) => {
  const unit = kitchenUnit(key), hung = unitHangsOnWall(unit);
  return DEFS.filter(f => suits(f.key, 'kitchen') && f.fits.minDepth <= unit.d + .01
    && (f.fits.stands !== 'worktop' || unit.worktop) && (f.fits.stands !== 'hung' || hung));
};

/** The lowest front a unit can hold: a leftover lower than this cannot be closed by another fitting, so the fitting
 * under it grows to close it. */
export const smallestFront = (design: KitchenFitDesign) =>
  Math.min(...allowedIn(unitOf(design)).map(f => fittingHeightsOf(design, f.key).min));

/** Whether a fitting kind is the whole front of this unit (it fills the inside and nothing stacks with it). */
export const takesWholeFront = (kind: string | undefined, unit: KitchenUnitKey | undefined) =>
  !!unit && ((fitting(kind)?.kitchen?.whole as readonly string[] | undefined)?.includes(unit) ?? false);

const round = (cm: number) => Math.round(cm * 100) / 100;

/**
 * Height a new fitting takes in a kitchen unit when `free` centimetres are open where it goes: all of it for a whole
 * front, else its usual height, grown to close a leftover lower than the unit's smallest front. Never more than the
 * fitting's highest on this piece (an oven stays 60 cm) and never more than is free.
 */
export function kitchenFitHeight(design: KitchenFitDesign, kind: string, free: number): number {
  const def = fitting(kind);
  if (!def) return free;
  const most = Math.min(fittingHeightsOf(design, kind).max, free);
  if (takesWholeFront(kind, unitOf(design))) return round(most);
  const usual = Math.min(fittingUsualHeightOf(design, kind), most);
  return round(free - usual < smallestFront(design) - .01 ? most : usual);
}

/** Why a whole front cannot go where only `free` of the unit's `inside` height is open, or '' when it can. */
export function wholeFrontProblem(kind: string, unit: KitchenUnitKey | undefined, free: number, inside: number): string {
  if (!takesWholeFront(kind, unit) || free >= inside - .05) return '';
  return 'Takes the whole cabinet front';
}

/** Whether Add fitting offers `kind` in bay `items` of a kitchen unit at all, beside the fit rules: one that can never fit the
 * unit's inside height (`inside`) is left out rather than shown greyed, a pull-out never goes in a unit hung on the wall
 * (above reach), and an open shelf is no fitting inside a cabinet (a shelf there is a board). */
export function kitchenOffers(kind: string, unit: KitchenUnitKey | undefined, inside: number, least: number): boolean {
  if (least > inside + .01 || hasTrait(kind, 'openShelf')) return false;
  return !(hasTrait(kind, 'pullout') && unitHangsOnWall(kitchenUnit(unit)));
}

/** Whether a bay `width` cm wide is within the widths a fitting is made for. */
export const withinMadeWidth = (kind: string, width: number) => width <= (fitting(kind)?.fits.maxWidth ?? Infinity) + .01;

type SizedUnit = Pick<EditorDesign, 'n' | 'secs'> & PanelStockDesign;
const acrossBay = (design: SizedUnit, i: number, w: number) => (design.secs[i] ?? []).filter(it => !it.w || it.w >= w - .01);

/** The widest a kitchen unit can be while every fitting across a whole bay stays within the width it is made in (an
 * oven housing stays an oven housing), given its bays' inside `widths` now. Infinity when nothing limits it. */
export function widestKitchenWidth(studioCtx: StudioContext, design: SizedUnit, widths: readonly number[]): number {
  const ws = widths.slice(0, design.n), inner = ws.reduce((s, w) => s + w, 0);
  let most = Infinity;
  ws.forEach((w, i) => {
    const limit = Math.min(...acrossBay(design, i, w).map(it => fitting(it.k)?.fits.maxWidth ?? Infinity));
    if (Number.isFinite(limit) && w > 0) most = Math.min(most, limit * inner / w);
  });
  return Number.isFinite(most) ? Math.floor((most + (design.n + 1) * wardrobePanelThickness(studioCtx, design)) * 10) / 10 : Infinity;
}

/** The outside widths a kitchen unit can have while a set made in fixed widths (waste bins) across a whole bay still goes in,
 * narrowest first, given its bays' inside `widths` now; null when it holds none. `usual` is the width of each a new one is
 * given: the cabinet the set is sold for where that is one of them, else the narrowest. */
export function setCabinetWidths(studioCtx: StudioContext, design: SizedUnit, widths: readonly number[]): readonly SetCabinetWidth[] | null {
  const ws = widths.slice(0, design.n), inner = ws.reduce((s, w) => s + w, 0), boards = (design.n + 1) * wardrobePanelThickness(studioCtx, design);
  let found: SetCabinetWidth[] | null = null;
  ws.forEach((w, i) => {
    for (const it of acrossBay(design, i, w)) {
      const made = madeWidths(it.k).map(set => {
        const min = Math.ceil((set.min * inner / w + boards) * 10 - 1e-6) / 10, max = Math.floor((set.max * inner / w + boards) * 10 + 1e-6) / 10;
        return { min, max, usual: set.cabinet >= min && set.cabinet <= max ? set.cabinet : min };
      });
      if (!made.length) continue;
      const others = found;
      found = !others ? made : made.flatMap(a => others.flatMap(b => {
        const min = Math.max(a.min, b.min), max = Math.min(a.max, b.max);
        return min > max ? [] : [{ min, max, usual: [a.usual, b.usual].find(v => v >= min && v <= max) ?? min }];
      }));
    }
  });
  return found;
}
export interface SetCabinetWidth { readonly min: number; readonly max: number; readonly usual: number }

/** The width nearest `requested` at which the unit still holds its set: as asked where a set goes in, else the usual width of
 * the nearest. */
export function nearestSetWidth(made: readonly SetCabinetWidth[], requested: number): number {
  const off = ({ min, max }: SetCabinetWidth) => Math.max(min - requested, requested - max, 0);
  const nearest = [...made].sort((a, b) => off(a) - off(b))[0];
  return !nearest || off(nearest) < .001 ? requested : nearest.usual;
}
