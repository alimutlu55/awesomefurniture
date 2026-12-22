import type { Board } from '../../drawings/cabinet-boards';
import { substrateOf } from '../../materials/substrate';

import type { StudioContext } from '../../catalog/studio-context';
/**
 * How far a shelf bends under what stands on it, and how far it may: the one sum the load checks (structure.ts) and the
 * thicker board a shelf takes (thicker-shelves.ts) both read.
 */

const G = 9.81;
/**
 * How far a shelf may sag after years under what stands on it, as a share of its clear span. It goes with `finalSag`: the
 * first day's sag is about a third of it for chipboard.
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
/** A sag seen on the first day, after years: the part from a load that stays grows by (1 + kDef), the part from what is
 * kept by (1 + STAYS · kDef). Eurocode 5's final deflection. */
const finalSag = (ownMm: number, keptMm: number, kDef: number) => ownMm * (1 + kDef) + keptMm * (1 + STAYS * kDef);

/** How far in from each end of the shelf an appliance's weight comes down, centimetres: an appliance is a stiff body on
 * its feet or its side edges, a few centimetres in from its sides, never spread over the board. A usual figure, as recalled. */
export const FEET_INSET = 5;

/**
 * How much a shelf bends, millimetres, at mid-span, after years: under `kg` of things kept on it, spread evenly, and
 * `fixedKg` standing on it for good (an appliance), which comes down in two lines FEET_INSET in from the shelf's ends
 * (F·a·(3L² − 4a²) / (4·E·depth·t³), two equal loads on a beam on two supports). The fixed part creeps in full, as the
 * shelf's own weight does.
 */
export function shelfSag(studioCtx: StudioContext, b: Board, spanCm: number, kg: number, decorId: string, fixedKg = 0): number {
  const s = substrateOf(studioCtx, decorId, b.cut.thickness), L = spanCm * 10, t = b.cut.thickness * 10, depth = (b.z1 - b.z0) * 10;
  if (L <= 0 || t <= 0 || depth <= 0) return 0;
  const bend = (pressure: number) => 5 * pressure * L ** 4 / (32 * s.bendingModulusMpa * t ** 3);
  const a = Math.min(FEET_INSET * 10, L / 2), onFeet = fixedKg * G * a * (3 * L * L - 4 * a * a) / (4 * s.bendingModulusMpa * depth * t ** 3);
  return finalSag(bend(s.densityKgM3 * G * t / 1e9) + onFeet, bend(kg * G / (L * depth)), s.kDef);
}
