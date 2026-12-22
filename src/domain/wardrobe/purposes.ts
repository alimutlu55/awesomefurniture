/**
 * Purposes: what a fitting is used for. Every purpose is either a possession (see possessions.ts,
 * the things Auto design plans for) or one of the general purposes below (spare room, boxes...).
 *
 * TO ADD A GENERAL PURPOSE: append one entry to GENERAL_PURPOSES. Its label, saved-project format
 * and zone style follow. Then say which fitting kinds offer it, in fittings.ts (`purposes`).
 * tests/architecture/fittings.test.ts checks every purpose.
 */
import { POSSESSIONS } from './possessions';
import type { PossessionKey } from './possessions';
import { ZONE_PRIORITY as Z } from './zone-style';
import type { ZoneStyle } from './zone-style';
import type { StorageLoad } from './storage-load';

export interface GeneralPurposeDef {
  readonly key: string;
  readonly label: string;
  readonly zone?: ZoneStyle;
  /** How heavy what it holds is (storage-load.ts): an empty purpose (free space, an appliance's own) weighs nothing. */
  readonly load: StorageLoad;
}

const TINT = { color: '#b78a4d', priority: Z.tint } as const;

export const GENERAL_PURPOSES = [
  { key: 'reserve', label: 'Adjustable storage', load: { kgPerM2: 30, stackCm: 30 }, zone: { color: '#8b9bb0', label: 'Adjustable', priority: Z.purpose } },
  { key: 'free', label: 'Free space', load: { kgPerM2: 0 } },
  { key: 'accessories', label: 'Accessories', load: { kgPerM2: 25 }, zone: { color: '#6f8fa3', label: 'Spare shelf', priority: Z.purpose } },
  { key: 'seasonal', label: 'Seasonal clothing', load: { kgPerM2: 30, stackCm: 35 }, zone: TINT },
  { key: 'luggage', label: 'Bags & luggage', load: { kgPerM2: 20 }, zone: TINT },
  { key: 'linen', label: 'Bedding & linen', load: { kgPerM2: 35, stackCm: 30 }, zone: TINT },
  { key: 'laundry', label: 'Laundry', load: { kgPerM2: 25, stackCm: 30 } },
  // Kitchen cabinets.
  { key: 'dishes', label: 'Plates & glasses', load: { kgPerM2: 80, stackCm: 25 } },
  { key: 'utensils', label: 'Cutlery & utensils', load: { kgPerM2: 40, stackCm: 10 } },
  { key: 'cookware', label: 'Pots & pans', load: { kgPerM2: 50, stackCm: 25 } },
  // Half a shelf of bottles, half of glasses: a full wine bottle is about 1.3 kg on 8 × 8 cm, 200 kg/m² standing close;
  // glasses about .25 kg on the same, 40 kg/m². They stand in one layer, whatever the room over them.
  { key: 'drinks', label: 'Bottles & glasses', load: { kgPerM2: 120 } },
  { key: 'food', label: 'Food & pantry', load: { kgPerM2: 60, stackCm: 25 } },
  { key: 'cleaning', label: 'Cleaning & bins', load: { kgPerM2: 40 } },
  // A full bin of kitchen waste, 275 kg to the cubic metre (food waste, 463 lb to the cubic yard: the US EPA's volume-to-weight
  // factors, 2016), given for a layer as deep as a low bin.
  { key: 'waste', label: 'Waste & recycling', load: { kgPerM2: 110, stackCm: 40 } },
  { key: 'appliance', label: 'Appliance', load: { kgPerM2: 0 } },
] as const satisfies readonly GeneralPurposeDef[];

export type GeneralPurpose = typeof GENERAL_PURPOSES[number]['key'];
export type Purpose = GeneralPurpose | PossessionKey;

/** One entry per purpose, general ones first, with its label and zone style. */
export const PURPOSES: readonly { readonly key: Purpose; readonly label: string; readonly zone?: ZoneStyle | undefined; readonly load: StorageLoad }[] = [
  ...GENERAL_PURPOSES,
  ...POSSESSIONS.map(p => ({
    key: p.key, label: p.label, load: p.load,
    // A possession on a shelf of its own shows as itself; the clothing possessions say so in their entry.
    zone: p.engine === 'shelf' ? { color: p.look.color, label: p.label, priority: Z.purpose } : 'zone' in p ? p.zone : undefined,
  })),
];

export const ALL_PURPOSES = PURPOSES.map(p => p.key);
export const purposeDef = (key: string | undefined) => PURPOSES.find(p => p.key === key);
