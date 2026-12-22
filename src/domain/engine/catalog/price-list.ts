import { type CreditCurrency } from '../../credits/credit-catalog';
import { CURRENCY_COSTS } from '../../credits/unit-economics';
import { getDecor } from '../../materials/decor-catalog';
import type { BoardDecorSKU } from '../../materials/decor-types';
import { SUBSTRATES, substrateOf } from '../../materials/substrate';
import { DEFAULT_BOARD_MM } from '../../make/board-stock';
import { hardware } from '../../hardware/hardware-registry';
import type { HardwareCategory } from '../../hardware/hardware-types';
import { listedProduct } from '../../hardware/piece-variants';

import type { StudioContext } from '../../catalog/studio-context';
/**
 * The price list the engine quotes from: boards, edge banding, hardware, a panel shop's services and a workshop's time,
 * in euro, converted to the visitor's currency with the same rates as the credits (unit-economics.ts).
 *
 * These are indicative trade prices for Poland and the EU in late 2026, before VAT, collected from public panel-shop and
 * hardware price lists. They are estimates: every quote says so and names `PRICES_AS_OF`. A supplier or a workshop
 * replaces them with its own list (the same shape) to quote its real prices.
 */
export const PRICES_AS_OF = '2026-11';

/** Finished board per square metre, by how the decor is made (melamine: at 18 mm). */
export const BOARD_EUR_M2: Readonly<Partial<Record<NonNullable<BoardDecorSKU['construction']>, number>>> = {
  melamine: 14, laminate_on_mdf: 40, lacquered_mdf: 70, veneered_mdf: 65, compact_hpl: 110, glass: 60, mirror: 55,
};
/** A melamine-faced chipboard thicker than the usual 18 mm costs in proportion to its thickness (25 mm: 25/18 of the price
 * above), since the chipboard is most of what is paid for. No price list was found to take the difference from: to confirm
 * with a workshop. A thinner one keeps the price of 18 mm. */
const thickBoardShare = (thicknessCm: number) => Math.max(1, thicknessCm * 10 / DEFAULT_BOARD_MM);
/** Clear-lacquered birch plywood by its thickness (mm): £102.12, £112.75 and £127.93 before VAT for a 2440 x 1220 mm sheet
 * of UV lacquered birch, 9, 12 and 15 mm, in a British sheet shop's public list (sheetmaterialswholesale.co.uk, December 2026), at
 * about 1.15 euro to the pound. To confirm with a workshop. Another thickness costs what the next one up does. A
 * business's own plywood is priced by its construction, as before. */
const LACQUERED_BIRCH_EUR_M2 = [{ mm: 9, eur: 39 }, { mm: 12, eur: 44 }, { mm: 15, eur: 49 }] as const;
const birchEurM2 = (thicknessCm: number) => (LACQUERED_BIRCH_EUR_M2.find(p => thicknessCm * 10 <= p.mm + .01) ?? LACQUERED_BIRCH_EUR_M2.at(-1)!).eur;
/** A thin back or drawer bottom (HDF), per square metre. */
export const THIN_BOARD_EUR_M2 = 4.5;
/** Thinner than this (centimetres), a chipboard or MDF board is priced as HDF. */
const THIN = 1;
/** A laminate-faced worktop (38 to 40 mm chipboard core, postformed edge), per square metre: the least a worktop costs. */
export const WORKTOP_EUR_M2 = 50;
/** From this thickness on (centimetres) a board is two boards' worth of core, sold at a worktop's price at least. */
const THICK = 3;
/** A stock sheet used at least this much is bought whole; a less used one is charged for its parts' area plus OFFCUT, as
 * panel shops charge a part sheet cut from their stock. */
export const WHOLE_SHEET = .5;
export const OFFCUT = .25;

/** Edge banding (ABS) per metre by its thickness (mm), the material. The 2 mm one stands to the 1 mm one as four decors sold
 * in both do in one shop's list, 23 mm wide: .37 and .55, .54 and .79, .56 and .72, .54 and .80 euro with VAT, 1.4 times on the
 * whole (umleimerkom.de, December 2026). To confirm with a workshop. Another thickness costs what the next one up does. */
const EDGE_BAND_EUR_M = [{ mm: 1, eur: .5 }, { mm: 2, eur: .7 }] as const;
export const edgeBandEurM = (mm: number): number => (EDGE_BAND_EUR_M.find(p => mm <= p.mm) ?? EDGE_BAND_EUR_M.at(-1)!).eur;

/** A panel shop's services. */
export const SERVICES_EUR = {
  /** Sawing, per metre of cut. */
  cutM: .8,
  /** Applying edge banding, per metre. */
  edgeM: .9,
  /** CNC drilling, per hole. */
  hole: .12,
  /** Routing a groove for a back, per metre. */
  grooveM: 1,
} as const;

/** A workshop's time, per hour, and its usual margin on materials and time. */
export const WORKSHOP = { hourEur: 35, margin: .25 } as const;

/** What one item of hardware costs when its registry entry gives no `costEur`, by kind of hardware. */
export const HARDWARE_FALLBACK_EUR: Readonly<Record<HardwareCategory, number>> = {
  connector: .15, fixing: .03, support: .1, hinge: 6, runner: 18, handle: 6, rail: 12, leg: 2, bracket: 3, lift: 90, mechanism: 120,
  plinth: 1, track: 80, lighting: 25, cable: 2,
};

/** Units of `currency` for one euro. */
export const perEuro = (currency: CreditCurrency) => CURRENCY_COSTS[currency].perUsd / CURRENCY_COSTS.eur.perUsd;

/** Price per square metre of a board of `decorId`, `thicknessCm` thick. An unknown decor is priced as melamine. */
export function boardEurM2(studioCtx: StudioContext, decorId: string, thicknessCm: number): number {
  let construction: NonNullable<BoardDecorSKU['construction']> = 'melamine';
  try {
    const decor = getDecor(studioCtx, decorId);
    if (decor.plies) return birchEurM2(thicknessCm);
    construction = decor.construction ?? 'melamine';
  } catch { /* unknown decor: melamine */ }
  // A thin board is HDF only where the substrate is (substrate.ts): thin glass, a mirror or compact laminate keeps its price.
  if (thicknessCm < THIN && substrateOf(studioCtx, decorId, thicknessCm).key === SUBSTRATES.hdf.key) return THIN_BOARD_EUR_M2;
  const eur = (BOARD_EUR_M2[construction] ?? BOARD_EUR_M2.melamine!) * (construction === 'melamine' ? thickBoardShare(thicknessCm) : 1);
  return thicknessCm < THICK ? eur : Math.max(eur, WORKTOP_EUR_M2);
}

/** Price per square metre of a kitchen run's part: a worktop in its decor but never under a laminate one, a backsplash
 * or a plinth as the board it is. */
export function runPartEurM2(studioCtx: StudioContext, kind: 'worktop' | 'backsplash' | 'plinth', decorId: string | undefined, thicknessCm: number): number {
  const board = decorId ? boardEurM2(studioCtx, decorId, thicknessCm) : 0;
  return kind === 'worktop' ? Math.max(board, WORKTOP_EUR_M2) : board;
}

/** Price of one item of hardware `key` (a pair, a piece, a set), or of one of `sizeMm` length for hardware sold by the metre:
 * what the product `item` states, else what this kind of hardware usually costs. */
export function hardwareEur(studioCtx: StudioContext, key: string, sizeMm?: number, item?: string): number {
  const entry = hardware(key);
  if (!entry) return HARDWARE_FALLBACK_EUR.fixing;
  const each = listedProduct(studioCtx, key, item)?.priceEur ?? entry.rules.costEur ?? HARDWARE_FALLBACK_EUR[entry.category];
  return entry.unit === 'm' && sizeMm ? each * sizeMm / 1000 : each;
}
