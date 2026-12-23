import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { hasOwnTop } from '../wardrobe/top-values';
import { piecePreset } from '../piece-presets';
import { FEET_INSET, SAG_LIMIT, STAYS } from './shelf-sag';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * What a piece's top is for: one entry each, with its weight, where that comes down, whether it stays and how far the top may
 * bend under it. Which one a piece is for is its preset's (`onTop`). Read by the top's own sums (top-bending.ts) and by what
 * the piece stands on or hangs from (structure.ts). A new thing is one more entry; nothing asks for one by name.
 *
 * What a thing weighs is the same in every home, so these are the check's own figures, as a purpose's load is
 * (wardrobe/purposes.ts), not settings of a business. The sources, read in December 2026:
 * - Television, 50 kg on two feet: a 75-inch one with its stand is 49.9 kg (sony.co.uk, KD-75ZH8, specifications); a
 *   65-inch one 15 to 30 kg. Its feet are 25 to 40 cm to either side of its middle, wherever in that a run bends most: stands
 *   differ, and a foot counted right over an upright would weigh nothing. How far out they are is to confirm with a workshop.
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
  /** How a finding names it, in brackets after the weight. */
  readonly says: string;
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

/** What a top may be for. */
export const TOP_LOADS = [
  { key: 'people', says: 'people sitting', stays: 0, sagLimit: SAG_LIMIT.hidden, lands: 2,
    // In the middle of the run, the worst place; where more than one has room, side by side about it.
    over: (_top, { x0, x1 }) => { const n = seats(x1 - x0); return Array.from({ length: n }, (_, i) => (x0 + x1) / 2 + (i - (n - 1) / 2) * SEAT_CM).map(at => ({ kg: PERSON_KG, from: at, to: at })); },
    kg: top => seats(top.w) * PERSON_KG },
  { key: 'everyday', says: 'everyday things', stays: STAYS, sagLimit: SAG_LIMIT.onShow,
    over: top => [{ kg: 15 * top.w * top.d / 1e4, from: 0, to: top.w }] },
  { key: 'television', says: 'television', stays: 1, sagLimit: SAG_LIMIT.onShow,
    over: (top, { x0, x1 }) => {
      const out = Math.min(TV_FEET_CM.most, Math.max(TV_FEET_CM.least, Math.abs((x0 + x1 - top.w) / 2))), { from, to } = middle(top, Math.max(0, Math.min(out, top.w / 2 - FEET_INSET)));
      return [from, to].map(at => ({ kg: TV_KG / 2, from: at, to: at }));
    } },
] as const satisfies readonly TopLoadDef[];

export type TopLoadKey = typeof TOP_LOADS[number]['key'];
export type TopLoad = TopLoadDef & { readonly key: TopLoadKey };
const topLoad = (key: TopLoadKey): TopLoad => TOP_LOADS.find(load => load.key === key)!;

/** Higher than this over the floor nothing is put on a top, centimetres: about a tall person's shoulder, as high as a
 * television is lifted and a lamp still lights something. What stands on a wardrobe is out of reach, and seldom there. */
export const TOP_LOAD_HEIGHT = 150;

/** Whether something is put on the piece's top: a wardrobe or storage piece with one level top, low enough. `y`: how high
 * the piece hangs or stands over the floor. A kitchen unit's top is its run's worktop. */
export const takesTopLoad = (design: EditorDesign, y = 0): boolean => hasOwnTop(design) && y + design.h <= TOP_LOAD_HEIGHT;

/** What the piece's top carries: its preset's (`onTop`), else everyday things; nothing where nothing is put on it. */
export const topLoadOf = (studioCtx: StudioContext, design: EditorDesign, y = 0): TopLoad | undefined =>
  takesTopLoad(design, y) ? topLoad(piecePreset(studioCtx, design.piecePreset)?.onTop ?? 'everyday') : undefined;

/** All that stands or sits on the piece's top, kilograms: what its legs or its hangers carry with it. */
export function topLoadKg(studioCtx: StudioContext, design: EditorDesign, y = 0): number {
  const load = topLoadOf(studioCtx, design, y);
  return !load ? 0 : load.kg?.(design) ?? load.over(design, { x0: 0, x1: design.w }).reduce((kg, strip) => kg + strip.kg, 0);
}
