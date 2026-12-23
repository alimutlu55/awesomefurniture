import { FITTING_HARDWARE_KEYS } from '../../../catalogue/domain/hardware/fitting-hardware';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { hardware } from '../../../catalogue/domain/hardware/hardware-registry';
import type { HardwareVariantSpec, SetSizeGeometry } from '../../../catalogue/domain/hardware/hardware-types';
import { backFaceOf, type PanelStockDesign } from './carcass';
import type { EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { fitting } from '../../../design/domain/wardrobe/fittings';

/**
 * Fittings bought whole in fixed sizes (waste bins): which set goes in an opening. The sizes are the variants of the
 * fitting's hardware entry that give a `set`, one table; the opening's clear width decides which of them go in, its clear
 * depth and height which of those. Where a tall and a low one both go in, the tall one does, unless the person took the low
 * one (`EditorItem.set`). A kind whose hardware is made in no fixed sizes has none, and every rule here passes it.
 * Centimetres.
 */
export type FittingSet = HardwareVariantSpec & { readonly set: SetSizeGeometry };

const EPS = .01;
const isSet = (v: HardwareVariantSpec): v is FittingSet => !!v.set;
/** The sets a fitting kind is made in, tallest first; none for a kind that is built to any size. */
export const setsOf = (kind: string | undefined): readonly FittingSet[] => (fitting(kind)?.hardware ?? [])
  .flatMap(key => (hardware(FITTING_HARDWARE_KEYS[key])?.variants ?? []).filter(isSet)).sort((a, b) => b.set.heightMm - a.set.heightMm);

/** Whether a fitting is bought whole in fixed sizes. */
export const comesInSets = (kind: string | undefined): boolean => setsOf(kind).length > 0;

const inWidth = (w: number) => ({ set }: FittingSet) => w >= set.insideMm.min / 10 - EPS && w <= set.insideMm.max / 10 + EPS;
type DepthDesign = PanelStockDesign & { readonly d: number };
/** The clear depth between the piece's back and its front edge. */
const clearDepth = (studioCtx: StudioContext, design: DepthDesign) => design.d - backFaceOf(studioCtx, design);

/** What stops every set of `kind` going in an opening `w` wide in this piece: it is between two sets' widths (the widest
 * under it and the narrowest over it), or the piece is too shallow (the least depth that will do). Null: one goes in, or the
 * kind is made in no fixed sizes. An opening past the narrowest or the widest is the fitting's own `fits`. */
export function setShortfall(studioCtx: StudioContext, design: DepthDesign, kind: string, w: number):
  { readonly what: 'between'; readonly under: number; readonly over: number } | { readonly what: 'depth'; readonly need: number } | null {
  const sets = setsOf(kind), wide = sets.filter(inWidth(w));
  if (!sets.length) return null;
  if (!wide.length) {
    const under = sets.map(s => s.set.insideMm.max / 10).filter(v => v < w), over = sets.map(s => s.set.insideMm.min / 10).filter(v => v > w);
    return under.length && over.length ? { what: 'between', under: Math.max(...under), over: Math.min(...over) } : null;
  }
  const need = Math.min(...wide.map(s => s.set.insideDepthMm)) / 10;
  return clearDepth(studioCtx, design) >= need - EPS ? null : { what: 'depth', need: Math.ceil((need + backFaceOf(studioCtx, design)) * 10 - 1e-6) / 10 };
}

/** The sets that go in an opening of the piece `w` wide and `h` high, the tallest first. */
export const setsThatFit = (studioCtx: StudioContext, design: DepthDesign, kind: string, w: number, h: number): readonly FittingSet[] =>
  setsOf(kind).filter(s => inWidth(w)(s) && s.set.heightMm / 10 <= h + EPS && s.set.insideDepthMm / 10 <= clearDepth(studioCtx, design) + EPS);

/** The set a fitting of the piece is, in an opening `w` wide and `h` high: the tallest that goes in, or the lowest where the
 * person took it. Undefined where none goes in, and for a kind made in no fixed sizes. */
export function setIn(studioCtx: StudioContext, design: DepthDesign, item: Pick<EditorItem, 'k' | 'set'>, w: number, h: number): FittingSet | undefined {
  const fits = setsThatFit(studioCtx, design, item.k, w, h);
  return item.set === 'low' ? fits.at(-1) : fits[0];
}

/** Which of a tall and a low set a fitting takes where both go in. */
export type SetChoice = 'tall' | 'low';
export const SET_CHOICES: readonly SetChoice[] = ['tall', 'low'];
/** What each is, in words. */
export const SET_CHOICE_MEANS: Readonly<Record<SetChoice, string>> = { tall: 'The tallest set that goes in.', low: 'The lowest set that goes in: it leaves a sink\'s bowl its room.' };
/** Whether the set in the opening is a tall one or a low one; undefined where none goes in. */
export function setChoiceIn(studioCtx: StudioContext, design: DepthDesign, item: Pick<EditorItem, 'k' | 'set'>, w: number, h: number): SetChoice | undefined {
  const taken = setIn(studioCtx, design, item, w, h);
  if (!taken) return undefined;
  return taken.set.heightMm === setsOf(item.k)[0]!.set.heightMm ? 'tall' : 'low';
}
/** Takes the tall set (saved as nothing) or the low one; false for a fitting made in no fixed sizes. */
export function chooseSet(it: EditorItem, choice: SetChoice): boolean {
  if (!setsOf(it.k).length) return false;
  if (choice === 'tall') delete it.set; else it.set = choice;
  return true;
}

/** The clear widths the sets of `kind` are made for, narrowest first, each with the cabinet it is sold for. */
export function madeWidths(kind: string): readonly { readonly min: number; readonly max: number; readonly cabinet: number }[] {
  const by = new Map(setsOf(kind).map(({ set }) => [set.cabinetMm, { min: set.insideMm.min / 10, max: set.insideMm.max / 10, cabinet: set.cabinetMm / 10 }]));
  return [...by.values()].sort((a, b) => a.min - b.min);
}

/** The set nearest to one that would go in an opening `w` wide where none does, the lowest of them: what is drawn there, so
 * the fit proof says what is wrong with it (fit-proof.ts). */
export function nearestSet(kind: string, w: number): FittingSet {
  const off = ({ set }: FittingSet) => Math.max(0, set.insideMm.min / 10 - w, w - set.insideMm.max / 10);
  return [...setsOf(kind)].sort((a, b) => off(a) - off(b) || a.set.heightMm - b.set.heightMm)[0]!;
}
