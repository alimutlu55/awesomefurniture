import { FITTINGS, fitting, givesWay, hasTrait, suits, type FittingDef } from '../wardrobe/fittings';
import { kitchenUnit, unitHangsOnWall } from './kitchen-units';
import { fittingHeightsOf, fittingUsualHeightOf, type FittingSizeDesign } from '../wardrobe/fitting-size-values';
import type { KitchenUnitKey } from './kitchen-units';
import type { EditorDesign } from '../wardrobe/editor-design';
import { wardrobePanelThickness, type PanelStockDesign } from '../wardrobe/carcass';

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

export { givesWay };
/** The height the fittings that give way hold in a bay: room Add item can have there, as they shrink or go. A whole front
 * can have it only when they are all the bay holds. */
export function roomGiven(items: readonly { readonly k: string; readonly h: number }[], kind: string, unit: KitchenUnitKey | undefined): number {
  if (takesWholeFront(kind, unit) && !items.every(it => givesWay(it.k))) return 0;
  return items.filter(it => givesWay(it.k)).reduce((sum, it) => sum + it.h, 0);
}

/** Where Add item makes room in bay `i` of a kitchen unit when no open space there can take a fitting: the stretch the topmost
 * fitting that gives way holds (makeRoom in kitchen-fit-commands.ts shrinks the Shelves nearest the top first), as laid out
 * in `layout` (absolute heights). Null in any other piece, in a bay a board crosses (`boards`) or where nothing gives way. */
export function givenRoom(design: Pick<EditorDesign, 'product' | 'secs'>, i: number,
  layout: readonly { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }[], boards: number) {
  if (design.product !== 'kitchen' || boards) return null;
  const items = design.secs[i] ?? [];
  for (let j = items.length - 1; j >= 0; j--) {
    const q = layout[j];
    if (q && givesWay(items[j]!.k)) return { x0: q.x0, x1: q.x1, y0: q.y0, y1: q.y1, w: q.x1 - q.x0, h: q.y1 - q.y0 };
  }
  return null;
}

/** Whether Add fitting offers `kind` in bay `items` of a kitchen unit at all, beside the fit rules: one that can never fit the
 * unit's inside height (`inside`) is left out rather than shown greyed, a pull-out never goes in a unit hung on the wall
 * (above reach), an open shelf is no fitting inside a cabinet (its shelves are), and a bay takes one set of Shelves, then
 * shelves on them. */
export function kitchenOffers(kind: string, items: readonly { readonly k: string }[], unit: KitchenUnitKey | undefined, inside: number, least: number): boolean {
  if (least > inside + .01 || hasTrait(kind, 'openShelf')) return false;
  if (hasTrait(kind, 'pullout') && unitHangsOnWall(kitchenUnit(unit))) return false;
  return !(givesWay(kind) && items.some(it => it.k === kind));
}

/** Whether a bay `width` cm wide is within the widths a fitting is made for. */
export const withinMadeWidth = (kind: string, width: number) => width <= (fitting(kind)?.fits.maxWidth ?? Infinity) + .01;

/** The widest a kitchen unit can be while every fitting across a whole bay stays within the width it is made in (an
 * oven housing stays an oven housing), given its bays' inside `widths` now. Infinity when nothing limits it. */
export function widestKitchenWidth(design: Pick<EditorDesign, 'n' | 'secs'> & PanelStockDesign, widths: readonly number[]): number {
  const ws = widths.slice(0, design.n), inner = ws.reduce((s, w) => s + w, 0);
  let most = Infinity;
  ws.forEach((w, i) => {
    const limit = Math.min(...(design.secs[i] ?? []).filter(it => !it.w || it.w >= w - .01).map(it => fitting(it.k)?.fits.maxWidth ?? Infinity));
    if (Number.isFinite(limit) && w > 0) most = Math.min(most, limit * inner / w);
  });
  return Number.isFinite(most) ? Math.floor((most + (design.n + 1) * wardrobePanelThickness(design)) * 10) / 10 : Infinity;
}
