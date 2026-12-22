import type { EditorDesign } from '../../wardrobe/editor-design';
import { hasOwnTop } from '../../wardrobe/top-values';
import { piecePreset } from '../../furniture/piece-presets';
import { FEET_INSET, SAG_LIMIT, STAYS } from './shelf-sag';

import type { StudioContext } from '../../catalog/studio-context';
/**
 * What stands, or sits, on a piece's top: one entry each, with its weight, where that comes down, whether it stays and how
 * far the top may bend under it. Read by the top's own sums (top-bending.ts), by what the piece stands on or hangs from
 * (structure.ts), by Size and by an agent's step. A new thing is one more entry; nothing asks for one by name.
 *
 * What a thing weighs is the same in every home, so these are the check's own figures, as a purpose's load is
 * (wardrobe/purposes.ts), not settings of a business. The sources, read in December 2026:
 * - Television, 50 kg on two feet: a 75-inch one with its stand is 49.9 kg (sony.co.uk, KD-75ZH8, specifications); a
 *   65-inch one 15 to 30 kg. Its feet are 25 to 40 cm to either side of its middle, wherever in that a run bends most: stands
 *   differ, and a foot counted right over an upright would weigh nothing. How far out they are is to confirm with a workshop.
 * - Aquarium, full, with its gravel: 226 kg for one of 40 gallons, 92 cm long (498 lb); 75 kg for one about 60 cm long, between
 *   the 121 lb of one 51 cm long and the 245 lb of one 77 cm long (petco.com, "aquarium sizes, weights and dimensions").
 *   Its bottom pane must be carried evenly, so the top may bend less under it. Its makers ask for a flat, level surface and
 *   give no figure: 1/300 of the span is to confirm with a workshop.
 * - People: seating at home is made for people up to 110 kg (EN 12520); one on every 60 cm of a seat, and sitting down hard
 *   as twice the weight, are to confirm with a workshop. A seat springs back when they get up, so it is not held to the
 *   lasting sag the eye sees on a shelf (1/200) but to what a loaded shelf behind doors may bend (1/100): to confirm with a
 *   workshop. What decides is whether it breaks (`lands`).
 * - Everyday things (a lamp, a plant, a few books: about 7 kg on a metre of a sideboard): 15 kg/m², our own estimate, to
 *   confirm with a workshop. CATAS loads a shelf at home with 100 kg/m² (shelf-sag.ts); a top is mostly bare, and what is
 *   heavy on it is what the other entries are for.
 */

/** Something on the top, or a part of it (one foot): `kg` shared evenly from `from` to `to`, centimetres from the piece's
 * left side (the two alike: one line across the top). */
export interface Strip { readonly kg: number; readonly from: number; readonly to: number }
/** A stretch across the piece, centimetres from its left side: a clear run of the top between two uprights. */
export interface Run { readonly x0: number; readonly x1: number }
export type TopSize = Readonly<Pick<EditorDesign, 'w' | 'd'>>;

interface TopLoadDef {
  readonly key: string;
  /** Its name in Size's row; `lengthCm` follows it where the thing comes in lengths. */
  readonly label: string;
  /** How a finding names it, in brackets after the weight. */
  readonly says: string;
  /** What it goes on: a top things stand on, a seat, or both. */
  readonly on: readonly ('top' | 'seat')[];
  /** How long it is, centimetres: it does not go on a shorter top. */
  readonly lengthCm?: number;
  /** Everything of it that the top carries when it stands the worst for `run`, the parts beside the run included. */
  readonly over: (top: TopSize, run: Run) => readonly Strip[];
  /** All of it on the piece, kilograms, where that is more than what stands the worst for one run (people on every seat). */
  readonly kg?: (top: TopSize) => number;
  /** How much of it is there for good and makes the board creep, 0 to 1. */
  readonly stays: number;
  /** How far the top may bend under it, as a share of its clear run. */
  readonly sagLimit: number;
  /** It comes down with this many times its weight, and the top must not break under that; absent: it is set down. */
  readonly lands?: number;
}

const PERSON_KG = 110, SEAT_CM = 60;
const seats = (cm: number) => Math.max(1, Math.floor(cm / SEAT_CM));
const middle = (top: TopSize, half: number) => ({ from: top.w / 2 - Math.min(half, top.w / 2), to: top.w / 2 + Math.min(half, top.w / 2) });
const TV_KG = 50, TV_FEET_CM = { least: 25, most: 40 };
const aquarium = (lengthCm: number, kg: number) => ({
  label: 'Aquarium', says: `aquarium, ${lengthCm} cm`, on: ['top'], lengthCm, over: (top: TopSize) => [{ kg, ...middle(top, lengthCm / 2) }], stays: 1, sagLimit: 1 / 300,
}) as const;

/** What a top may be asked to carry, in the order Size offers it. */
export const TOP_LOADS = [
  { key: 'people', label: 'People sit on it', says: 'people sitting', on: ['seat'], stays: 0, sagLimit: SAG_LIMIT.hidden, lands: 2,
    // In the middle of the run, the worst place; where more than one has room, side by side about it.
    over: (_top, { x0, x1 }) => { const n = seats(x1 - x0); return Array.from({ length: n }, (_, i) => (x0 + x1) / 2 + (i - (n - 1) / 2) * SEAT_CM).map(at => ({ kg: PERSON_KG, from: at, to: at })); },
    kg: top => seats(top.w) * PERSON_KG },
  { key: 'everyday', label: 'Everyday things', says: 'everyday things', on: ['top', 'seat'], stays: STAYS, sagLimit: SAG_LIMIT.onShow,
    over: top => [{ kg: 15 * top.w * top.d / 1e4, from: 0, to: top.w }] },
  { key: 'television', label: 'Television', says: 'television', on: ['top'], stays: 1, sagLimit: SAG_LIMIT.onShow,
    over: (top, { x0, x1 }) => {
      const out = Math.min(TV_FEET_CM.most, Math.max(TV_FEET_CM.least, Math.abs((x0 + x1 - top.w) / 2))), { from, to } = middle(top, Math.max(0, Math.min(out, top.w / 2 - FEET_INSET)));
      return [from, to].map(at => ({ kg: TV_KG / 2, from: at, to: at }));
    } },
  { key: 'aquarium-60', ...aquarium(60, 75) },
  { key: 'aquarium-100', ...aquarium(100, 226) },
] as const satisfies readonly TopLoadDef[];

export type TopLoadKey = typeof TOP_LOADS[number]['key'];
export type TopLoad = TopLoadDef & { readonly key: TopLoadKey };
export const TOP_LOAD_KEYS = TOP_LOADS.map(load => load.key);
export const topLoad = (key: TopLoadKey): TopLoad => TOP_LOADS.find(load => load.key === key)!;

/** Higher than this over the floor nothing is put on a top, centimetres: about a tall person's shoulder, as high as a tank or a
 * television is lifted and a lamp still lights something. What stands on a wardrobe is out of reach, and seldom there. */
export const TOP_LOAD_HEIGHT = 150;

const isSeat = (studioCtx: StudioContext, design: EditorDesign) => piecePreset(studioCtx, design.piecePreset)?.heightFor === 'seat';

/** What a piece's top is for when nobody said: its preset's (`onTop`), else everyday things. */
export const usualTopLoad = (studioCtx: StudioContext, design: EditorDesign): TopLoadKey => piecePreset(studioCtx, design.piecePreset)?.onTop ?? 'everyday';

/** Whether something is put on the piece's top: a wardrobe or storage piece with one level top, low enough. `y`: how high
 * the piece hangs or stands over the floor. A kitchen unit's top is its run's worktop. */
export const takesTopLoad = (design: EditorDesign, y = 0): boolean => hasOwnTop(design) && y + design.h <= TOP_LOAD_HEIGHT;

/** What the piece's top carries: what was said, else what it is for; nothing where nothing is put on it. */
export const topLoadOf = (studioCtx: StudioContext, design: EditorDesign, y = 0): TopLoad | undefined =>
  takesTopLoad(design, y) ? topLoad(design.onTop ?? usualTopLoad(studioCtx, design)) : undefined;

/** What the piece's top may be asked to carry: what goes on a seat where it is one, else what stands on a top; and what was said. */
export function topLoadsFor(studioCtx: StudioContext, design: EditorDesign, y = 0): readonly TopLoad[] {
  if (!takesTopLoad(design, y)) return [];
  const use = isSeat(studioCtx, design) ? 'seat' : 'top';
  return (TOP_LOADS as readonly TopLoad[]).filter(load => load.on.includes(use) || load.key === design.onTop);
}

/** All that stands or sits on the piece's top, kilograms: what its legs or its hangers carry with it. */
export function topLoadKg(studioCtx: StudioContext, design: EditorDesign, y = 0): number {
  const load = topLoadOf(studioCtx, design, y);
  return !load ? 0 : load.kg?.(design) ?? load.over(design, { x0: 0, x1: design.w }).reduce((kg, strip) => kg + strip.kg, 0);
}
