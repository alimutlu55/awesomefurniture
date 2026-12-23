import type { Board } from '../boards/cabinet-boards';
import { decorOf } from '../../../build/domain/make-parts';
import { bendingStrength, substrateOf } from '../../../catalogue/domain/materials/substrate';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { type BeamLoad, boardSag, G } from './shelf-sag';
import { type Run, topLoadOf } from './top-loads';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Whether a piece's top holds what stands or sits on it (top-loads.ts): read by the load checks (structure.ts), by the
 * thicker top a weak one takes and by the start of a new piece (thicker-top.ts), so they cannot disagree.
 *
 * Each clear run between two uprights is a board on two supports, as a shelf is (shelf-sag.ts `boardSag`), with the part of
 * the load that comes down on it. A top that runs on over an upright is a little stiffer than that; the back under its
 * rear edge helps too: neither is counted, as for a shelf.
 */
export interface TopBend {
  /** The top in the piece's board list (a very wide piece's is cut in two), and the clear run, centimetres. */
  readonly board: number;
  readonly run: Run;
  /** How far it bends after years and how far it may, millimetres. */
  readonly sag: number;
  readonly limit: number;
  /** What stands there, kilograms: all of it, also what is beside the run. */
  readonly kg: number;
  /** What comes down on it when it lands (someone sitting down), and the most the board takes there before it breaks,
   * kilograms; absent where it is set down. */
  readonly landing?: { readonly kg: number; readonly limit: number } | undefined;
}

/** Less than this is a touch, centimetres; a gap shorter than `LEAST_RUN` is no run. */
const TOUCH = .05, LEAST_RUN = 1;

/** Whether `b` stands under `top` and carries it: an upright that reaches it over at least half its depth (a side, a
 * partition, a loose upright), never a front or the back. */
const carries = (top: Board) => (b: Board) => b.stock === 'carcass' && b.x1 - b.x0 < Math.min(b.y1 - b.y0, b.z1 - b.z0) && b.z1 - b.z0 >= (top.z1 - top.z0) / 2
  && b.y0 < top.y0 - TOUCH && b.y1 > top.y0 - TOUCH;

/** The top's clear runs between what it rests on, left to right, each with its board. */
export function topRuns(boards: readonly Board[]): { readonly board: number; readonly run: Run }[] {
  const tops = boards.flatMap((b, i) => b.name === 'Top' ? [i] : []), first = boards[tops[0] ?? -1];
  if (!first) return [];
  const under = boards.filter(carries(first)).sort((a, b) => a.x0 - b.x0), runs: { board: number; run: Run }[] = [];
  let x0 = under[0]?.x1 ?? 0;
  for (const b of under.slice(1)) {
    const mid = (x0 + b.x0) / 2, board = tops.find(i => boards[i]!.x0 < mid && boards[i]!.x1 > mid);
    if (b.x0 - x0 > LEAST_RUN && board !== undefined) runs.push({ board, run: { x0, x1: b.x0 } });
    x0 = Math.max(x0, b.x1);
  }
  return runs;
}

/** What each clear run of the piece's top bears; none where nothing is put on it. `y`: how high the piece is over the floor. */
export function topBends(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[], y = 0): TopBend[] {
  const load = topLoadOf(studioCtx, design, y);
  if (!load) return [];
  return topRuns(boards).map(({ board, run }) => {
    const b = boards[board]!, decor = decorOf(studioCtx, b, design), span = run.x1 - run.x0, strips = load.over(design, run);
    const on = strips.flatMap((strip): BeamLoad[] => {
      const from = Math.max(strip.from, run.x0), to = Math.min(strip.to, run.x1), line = strip.to - strip.from < TOUCH;
      return to < from ? [] : [{ kg: line ? strip.kg : strip.kg * (to - from) / (strip.to - strip.from), from: from - run.x0, to: to - run.x0, stays: load.stays }];
    });
    const one = strips[0]?.kg ?? 0, landing = load.lands ? { kg: one * load.lands, limit: one * load.lands / landed(studioCtx, b, span, on, load.lands, decor) } : undefined;
    return { board, run, sag: boardSag(studioCtx, b, span, on, decor), limit: span * 10 * load.sagLimit, kg: strips.reduce((kg, strip) => kg + strip.kg, 0), ...(landing ? { landing } : {}) };
  });
}

/** How near a board is to breaking under loads that land on it with `times` their weight, 1 where it breaks: the stress at
 * mid-span, where who sits is worst (a line load F at `a` from its nearer support: 3·F·a / (depth·t²)). */
function landed(studioCtx: StudioContext, b: Board, spanCm: number, loads: readonly BeamLoad[], times: number, decorId: string): number {
  const t = b.cut.thickness * 10, depth = (b.z1 - b.z0) * 10;
  const stress = loads.reduce((sum, q) => sum + 3 * q.kg * times * G * Math.min(q.from, spanCm - q.from) * 10 / (depth * t * t), 0);
  return stress / bendingStrength(substrateOf(studioCtx, decorId, b.cut.thickness), b.cut.thickness);
}

/** How hard a run works, as a share of what it may: the sag, or what lands on it. */
export const topUse = (bend: TopBend) => Math.max(bend.sag / bend.limit, bend.landing ? bend.landing.kg / bend.landing.limit : 0);
