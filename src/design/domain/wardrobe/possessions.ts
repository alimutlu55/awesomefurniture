/**
 * Possessions: everything a person stores that Auto design plans for.
 *
 * THIS FILE IS THE ONLY PLACE TO ADD A POSSESSION THAT STANDS ON A SHELF (bags, hats, folded
 * blankets in baskets...). Append one `engine: 'shelf'` entry to POSSESSIONS and the following
 * follow from it, with no other edit:
 *   - the planner category: demand, frequency and reach-band weights, shelf modules, capacity
 *   - the wizard "What do you store?" field, its limits and its saved value
 *   - the saved-project format (purpose and need), the item purpose label and colour
 *   - the Add item menu card, its shelf command, the drawn items on the shelf in 3D
 *   - the "room for N of M" report after Auto design
 * `tests/architecture/possessions.test.ts` walks every entry through all of these. If you add an
 * entry and a test fails, that test names the step that is missing.
 *
 * The six clothing possessions are `engine: 'bespoke'`: their fittings (rails, drawers, trouser
 * pull-outs...) have hand-written capacity rules in the planner. A new kind of fitting needs
 * engine work; a new thing to put on a shelf does not.
 */

import { ZONE_PRIORITY } from './zone-style';
import type { ZoneStyle } from './zone-style';
import type { StorageLoad } from './storage-load';

/** A shelf that holds one possession. Centimetres. */
export interface ShelfHolder {
  /** Shelf height. A lower shelf holds none. */
  readonly height: number;
  /** Width one unit takes, including the gap to the next. */
  readonly pitch: number;
  /** Width kept free at the ends of the shelf. */
  readonly margin: number;
  /** Most shelves of this kind the planner stacks in one module. */
  readonly maxStack: number;
  /** Size of one unit as drawn standing on the shelf. */
  readonly unit: { readonly width: number; readonly depth: number; readonly height: number; readonly handle: boolean };
}

interface Common {
  /** The planner category, the `needs` key and the item purpose are all this one word. */
  readonly key: string;
  /** Shown for the purpose, in the wizard and in the Add menu. */
  readonly label: string;
  /** Wizard field: starting count and the most the field accepts. */
  readonly need: { readonly default: number; readonly max: number };
  /** Weights the planner trades off with the other possessions. */
  readonly planner: {
    /** How often it is used: 1 is daily. Scales the benefit of storing it well. */
    readonly frequency: number;
    /** Share of the reach height where it is best kept: [low, high]. Outside it loses benefit. */
    readonly home: readonly [number, number];
  };
  /** How its zone is drawn when it changes what the zone is (see zone-style.ts). Optional. */
  readonly zone?: ZoneStyle;
  /** How heavy it is where it is kept, for the engine's load checks (storage-load.ts). */
  readonly load: StorageLoad;
}

export interface BespokePossession extends Common {
  readonly engine: 'bespoke';
  /** 24 px line icon path, used where a person counts what they own. */
  readonly icon: string;
}

export interface ShelfPossession extends Common {
  readonly engine: 'shelf';
  readonly holder: ShelfHolder;
  readonly look: {
    /** Colour of its zone in the layout drawings. */
    readonly color: string;
    /** 24 px line icon path, used on the Add item card and the layout drawings. */
    readonly icon: string;
    /** Stroke of the large Add item card illustration. */
    readonly stroke: string;
  };
  /** Add item card. The planner never reads this. */
  readonly menu: { readonly why: string; /** How it stands there, in a few words on its card. */ readonly note: string; readonly score: number };
}

export type Possession = BespokePossession | ShelfPossession;

export const POSSESSIONS = [
  {
    key: 'short', label: 'Shirts & jackets', engine: 'bespoke', need: { default: 24, max: 150 }, planner: { frequency: 1, home: [.4, 1] }, load: { kgPerMetre: 10 },
    icon: 'M12 7.5V6a2 2 0 1 1 2 2M12 7.5 3 13v1.5h18V13z',
  },
  {
    key: 'long', label: 'Dresses & coats', engine: 'bespoke', need: { default: 6, max: 80 }, planner: { frequency: .6, home: [.4, 1] }, load: { kgPerMetre: 18 },
    icon: 'M9 3h6l-.8 5L19 21H5l4.8-13z',
  },
  {
    key: 'pants', label: 'Trousers & jeans', engine: 'bespoke', need: { default: 12, max: 100 }, planner: { frequency: .9, home: [.2, .8] },
    // Hung over a rack's bars, 15 kg a metre. Folded on a shelf or in a drawer: a stack of eight pairs of jeans, about
    // 5.5 kg on 30 × 40 cm, is 46 kg/m²; with the gaps a shelf keeps, about 35 kg/m², weighed 25 cm high.
    load: { kgPerMetre: 15, folded: { kgPerM2: 35, stackCm: 25 } },
    zone: { color: '#9876ac', label: 'Trousers', priority: ZONE_PRIORITY.purpose },
    icon: 'M6.5 3h11l1 18h-4.2L12 10l-2.3 11H5.5z',
  },
  {
    key: 'folded', label: 'T-shirts & knitwear', engine: 'bespoke', need: { default: 30, max: 200 }, planner: { frequency: 1, home: [.2, .8] }, load: { kgPerM2: 30, stackCm: 25 },
    icon: 'M8 4 3 7l2 4 3-1v10h8V10l3 1 2-4-5-3a4 4 0 0 1-8 0z',
  },
  {
    key: 'shoes', label: 'Shoes', engine: 'bespoke', need: { default: 8, max: 80 }, planner: { frequency: .8, home: [0, .4] }, load: { kgPerM2: 25 },
    icon: 'M3 18v-6.5l5 .8 3-4.3 2.4 1-1 3.2 6.6 2a3 3 0 0 1 2 2.8v1zM3 15h18',
  },
  {
    key: 'small', label: 'Underwear & socks', engine: 'bespoke', need: { default: 30, max: 200 }, planner: { frequency: 1, home: [.4, .8] }, load: { kgPerM2: 20, stackCm: 12 },
    zone: { color: '#c0668a', label: 'Underwear & socks', priority: ZONE_PRIORITY.purpose },
    icon: 'M9 3h6v8.5l3.2 3.6a3 3 0 0 1-2.2 4.9h-3.8a5 5 0 0 1-3.6-1.5L6.4 16.4 9 11.5z',
  },
  {
    key: 'handbags', label: 'Handbags', engine: 'shelf', need: { default: 0, max: 60 }, planner: { frequency: .7, home: [.25, .85] }, load: { kgPerM2: 15 },
    // A medium tote: 31 × 14 × 23 cm, standing upright, 33 cm each with a 2 cm gap.
    holder: { height: 25, pitch: 33, margin: 2, maxStack: 3, unit: { width: 31, depth: 14, height: 23, handle: true } },
    look: { color: '#a0664f', icon: 'M6 9h12l1 11H5L6 9Zm3 0V7a3 3 0 0 1 6 0v2', stroke: '#6b4a3a' },
    menu: { why: 'Bags stand upright on a shelf', note: 'Upright on a shelf', score: 42 },
  },
  {
    key: 'books', label: 'Books', engine: 'shelf', need: { default: 0, max: 400 }, planner: { frequency: .4, home: [.15, .85] },
    // A run of books 20 cm long (about eight hardbacks or twelve paperbacks), standing on a shelf 25 cm deep: books are
    // heavy, about 25 kg a metre of shelf, which over a 25 cm depth is 100 kg/m².
    load: { kgPerM2: 100 },
    holder: { height: 28, pitch: 20, margin: 2, maxStack: 3, unit: { width: 19, depth: 17, height: 24, handle: false } },
    look: { color: '#7a6a4f', icon: 'M5 4h3v16H5zM9 4h3v16H9zM13.5 5.2l2.9-.8 3.6 14.6-2.9.8z', stroke: '#5a4a36' },
    menu: { why: 'Books stand in a row on a shelf', note: 'In a row on a shelf', score: 30 },
  },
] as const satisfies readonly Possession[];

export type PossessionKey = typeof POSSESSIONS[number]['key'];
export type ShelfPossessionEntry = Extract<typeof POSSESSIONS[number], { engine: 'shelf' }>;
export type ShelfKey = ShelfPossessionEntry['key'];
export type BespokeKey = Exclude<PossessionKey, ShelfKey>;

export const POSSESSION_KEYS = POSSESSIONS.map(p => p.key) as readonly PossessionKey[];
export const SHELF_POSSESSIONS = POSSESSIONS.filter((p): p is ShelfPossessionEntry => p.engine === 'shelf');

/** Every possession a saved design may need, with the project's own count. */
export type Needs = Readonly<Record<BespokeKey, number>> & Readonly<Partial<Record<ShelfKey, number | undefined>>>;

/** The line icon a possession is drawn with where people count what they own. */
export const possessionIcon = (p: Possession) => p.engine === 'shelf' ? p.look.icon : p.icon;

export const possession = (key: string): Possession | undefined => (POSSESSIONS as readonly Possession[]).find(p => p.key === key);
export const shelfPossession = (key: string): ShelfPossessionEntry | undefined => SHELF_POSSESSIONS.find(p => p.key === key);

/** Starting counts for a new design, from each possession's own default. */
export const defaultNeeds = () => Object.fromEntries(POSSESSIONS.map(p => [p.key, p.need.default])) as Record<PossessionKey, number>;

/** How many units stand on a shelf of this width. */
export const unitsOnShelf = (holder: ShelfHolder, widthCm: number) => Math.max(0, Math.floor((widthCm - holder.margin) / holder.pitch));
/** Whether an item of this kind could hold the possession: a shelf tall enough and wide enough for one unit. */
export const shelfFits = (holder: ShelfHolder, widthCm: number, heightCm: number) => heightCm >= holder.height - .01 && unitsOnShelf(holder, widthCm) >= 1;
