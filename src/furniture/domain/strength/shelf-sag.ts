import type { Board } from '../boards/cabinet-boards';
import { substrateOf } from '../../../catalogue/domain/materials/substrate';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * How far a board on two supports bends under what stands on it, and how far a shelf may: the one sum the load checks
 * (structure.ts), the thicker board a shelf takes (thicker-shelves.ts) and a piece's top (top-bending.ts) all read.
 */

export const G = 9.81;
/**
 * How far a shelf may sag after years under what stands on it, as a share of its clear span. It goes with the
 * creep `boardSag` counts: the first day's sag is about a third of it for chipboard.
 *
 * - `onShow`, a shelf no door covers, or only a glass one: 1/200. The furniture test laboratory CATAS says most technical
 *   specifications ask 0.5 % of the span, 3.8 mm on 760 mm
 *   (https://catas.com/uploads/media/mobili-e-ripiani-imbarcati-alcune-considerazioni-eng.pdf; the same page tests a shelf
 *   at home with 100 kg/m², 150 in a kitchen), and the first-day target woodworkers use, 0.02 inch a foot (1/600, the
 *   Sagulator's), is about 1/200 once chipboard has crept.
 * - `hidden` behind doors: 1/100, the deflection furniture practice accepts for a loaded storage shelf (a millimetre in ten
 *   centimetres: seen when looked for, never a defect).
 *
 * What a board bends is the same in every workshop, so these are the check's own figures, as the span table is
 * (carcass.ts SHELF_SPAN), not settings of a business.
 */
export const SAG_LIMIT = { onShow: 1 / 200, hidden: 1 / 100 } as const;
/**
 * The share of what is kept that stays on a shelf for good (Eurocode 0's quasi-permanent factor for storage, ψ2 = 0.8):
 * that part creeps, the rest comes and goes. Checked in December 2026 against a published summary of EN 1990's table
 * of ψ factors (category E, storage areas: ψ0 1.0, ψ1 0.9, ψ2 0.8), not against the standard's own text.
 */
export const STAYS = .8;
/** How far in from each end of the shelf an appliance's weight comes down, centimetres: an appliance is a stiff body on
 * its feet or its side edges, a few centimetres in from its sides, never spread over the board. A usual figure, as recalled. */
export const FEET_INSET = 5;

/** What lies on a board between its two supports: `kg` shared evenly from `from` to `to`, centimetres from the left support
 * (the two alike: one line across the board). `stays`: how much of it is there for good, 0 to 1: that part creeps. */
export interface BeamLoad { readonly kg: number; readonly from: number; readonly to: number; readonly stays: number }

/** What a line load adds to the sag at mid-span, by how far it is from its nearer support, and the same added up along the board from
 * one support (a uniform load all along makes 5/8·L⁴ of it: the usual 5·p·L⁴ / (32·E·t³)). */
const lineAt = (a: number, L: number) => a * (3 * L * L - 4 * a * a);
const upTo = (x: number, L: number): number => x <= L / 2 ? x * x * (1.5 * L * L - x * x) : 5 / 8 * L ** 4 - upTo(L - x, L);
/** Shorter than this a load is a line across the board, millimetres. */
const LINE = .1;

/**
 * How much a board bends at mid-span, millimetres, after years: on two supports `spanCm` apart, under its own weight and
 * `loads`. A line load F at `a` from its nearer support bends it F·a·(3L² − 4a²) / (4·E·depth·t³); a load spread over a
 * stretch is that added up along it. A load off the middle bends a board most a little off the middle too: at most 2.5 %
 * more than here. What stays grows by the substrate's creep, 1 + kDef (Eurocode 5's final deflection), its own weight always.
 */
export function boardSag(studioCtx: StudioContext, b: Board, spanCm: number, loads: readonly BeamLoad[], decorId: string): number {
  const s = substrateOf(studioCtx, decorId, b.cut.thickness), L = spanCm * 10, t = b.cut.thickness * 10, depth = (b.z1 - b.z0) * 10;
  if (L <= 0 || t <= 0 || depth <= 0) return 0;
  const own: BeamLoad = { kg: s.densityKgM3 * depth * L * t / 1e9, from: 0, to: spanCm, stays: 1 };
  return [own, ...loads].reduce((sag, q) => {
    const from = q.from * 10, to = q.to * 10, shape = to - from < LINE ? lineAt(Math.min(from, L - from), L) : (upTo(to, L) - upTo(from, L)) / (to - from);
    return sag + q.kg * G * shape / (4 * s.bendingModulusMpa * depth * t ** 3) * (1 + q.stays * s.kDef);
  }, 0);
}

/**
 * How much a shelf bends, millimetres, at mid-span, after years: under `kg` of things kept on it, spread evenly, of which
 * STAYS is there for good, and `fixedKg` standing on it for good (an appliance), which comes down in two lines FEET_INSET
 * in from the shelf's ends.
 */
export function shelfSag(studioCtx: StudioContext, b: Board, spanCm: number, kg: number, decorId: string, fixedKg = 0): number {
  const a = Math.min(FEET_INSET, spanCm / 2);
  return boardSag(studioCtx, b, spanCm, [{ kg, from: 0, to: spanCm, stays: STAYS },
    ...fixedKg ? [a, spanCm - a].map(at => ({ kg: fixedKg / 2, from: at, to: at, stays: 1 })) : []], decorId);
}

/** From this share of its limit, a part is reported as near it. */
export const NEAR = .85;
