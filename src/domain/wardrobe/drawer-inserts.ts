import type { FurnitureKind } from '../furniture/furniture-module';
import { shareMillimetres } from '../geometry/millimetres';
import { INSERT_BOARD } from '../materials/decor-library';
import type { EditorItem } from './editor-design';
import { fitting, hasTrait } from './fittings';
import type { Purpose } from './purposes';

/**
 * Drawer inserts: a loose grid of thin plywood dividers standing in a drawer, that parts it in compartments. THIS IS THE
 * ONLY PLACE THAT DEFINES ONE. An entry says what it is for and the compartments it is after; how many go in a drawer, and
 * so how big each comes out, is worked out from the drawer's own box (`insertGrid`), the same for every entry.
 *
 * TO ADD ONE: append an entry, then state it in every profile (`npm run profile -- adopt|decline`). Everything else reads it.
 *
 * Millimetres throughout: what a workshop cuts. Where the numbers are from:
 * - Cutlery: dividers about 50 mm high as makers sell them (Naber's insert for an 800 mm cabinet, 50 mm high, 10
 *   compartments across 700 to 740 mm: naber.com, 8034130; a wooden tray of 60 mm in 9.5 mm maple: Lee Valley).
 *   80 to 95 mm across and 260 mm long at the least: common practice, to confirm with a workshop.
 * - Spices: a jar lying down is 127 mm long and 51 mm across, a small one 114 mm (verticalspice.com/standard-spice-jar), so
 *   a row takes the small one at the least and the usual one where there is room. A crossing divider each two jars or more.
 * - Jewellery, socks and underwear: no maker's sizes were found; common practice, to confirm with a workshop.
 */
export interface InsertSplit {
  /** Never smaller than this. */
  readonly least: number;
  /** As near this as whole compartments come. */
  readonly aim: number;
}
export interface DrawerInsertDef {
  readonly key: string;
  readonly name: string;
  /** What it is for, in one plain line. */
  readonly holds: string;
  /** Its compartments across the drawer, and front to back. */
  readonly across: InsertSplit;
  readonly deep: InsertSplit;
  /** One row more along the drawer's front, for small things. */
  readonly front?: InsertSplit;
  /** How high its dividers stand. */
  readonly height: InsertSplit;
  /** What a drawer keeps that it suits best, the first what a drawer with nothing chosen is given with it. */
  readonly stores: readonly Purpose[];
  /** The furniture it suits, whatever the drawer keeps. */
  readonly stands: readonly FurnitureKind[];
}

export const DRAWER_INSERTS = [
  { key: 'cutlery', name: 'Cutlery', holds: 'Long rows for knives, forks and spoons, a short one in front for small things',
    across: { least: 80, aim: 88 }, deep: { least: 260, aim: 320 }, front: { least: 60, aim: 100 }, height: { least: 40, aim: 50 },
    stores: ['utensils'], stands: ['kitchen'] },
  { key: 'spices', name: 'Spices', holds: 'Rows for spice jars lying down, their labels up',
    across: { least: 104, aim: 210 }, deep: { least: 116, aim: 130 }, height: { least: 40, aim: 50 },
    stores: ['food'], stands: ['kitchen'] },
  { key: 'socks', name: 'Socks and underwear', holds: 'A place for each rolled pair',
    across: { least: 90, aim: 100 }, deep: { least: 100, aim: 120 }, height: { least: 90, aim: 100 },
    stores: ['small'], stands: ['wardrobe'] },
  { key: 'jewellery', name: 'Jewellery', holds: 'Small squares for rings, watches and chains',
    across: { least: 60, aim: 70 }, deep: { least: 60, aim: 70 }, height: { least: 30, aim: 40 },
    stores: ['accessories'], stands: ['wardrobe'] },
] as const satisfies readonly DrawerInsertDef[];
export type DrawerInsertKey = typeof DRAWER_INSERTS[number]['key'];
/** Whether a fitting is a drawer an insert stands in: a box with a front of its own, not a shoe tray and not a basket. */
export const takesInsert = (kind: string | undefined): boolean => hasTrait(kind, 'drawerBox') && !!fitting(kind)?.innerFront;
/** The insert a fitting holds. */
export const insertIn = (item: Pick<EditorItem, 'k' | 'insert'> | undefined): DrawerInsertKey | undefined => item && takesInsert(item.k) ? drawerInsert(item.insert)?.key : undefined;
/** The insert a drawer holds, as its front says it (cabinet-boards.ts `Board.insert`); nothing where it holds none. */
export const insertHeld = (item: Parameters<typeof insertIn>[0]): { readonly insert?: DrawerInsertKey } => { const insert = insertIn(item); return insert ? { insert } : {}; };
export const drawerInsert = (key: string | undefined): (DrawerInsertDef & { readonly key: DrawerInsertKey }) | undefined => DRAWER_INSERTS.find(def => def.key === key);

/**
 * How it is fitted:
 * - It is smaller than the drawer inside, so it lifts out: 1 mm at each side and behind (a divider about 1/32 inch short of
 *   its drawer: learn.kregtool.com, kitchen drawer divider), and 4 mm in front, where the heads of a handle's bolts stand in
 *   the drawer (an M4 pan head is 3.1 mm high: ISO 7045). To confirm with a workshop.
 * - It ends this far under the top of the drawer's sides (at least half an inch: familyhandyman.com, drawer dividers), so
 *   nothing in it meets what the drawer slides under.
 * - Dividers cross in half-lap joints: a slot half the height in each, no glue. The slot is this much wider than the board
 *   and this much past the middle: it takes the thickest sheet the board's maker sends (9.5 mm), and both dividers stand on
 *   the drawer's bottom. To confirm with a workshop.
 */
export const INSERT_FIT = { sideMm: 1, backMm: 1, frontMm: 4, underTopMm: 12, lapMm: .5 } as const;
const PLAY = { wide: 2 * INSERT_FIT.sideMm, deep: INSERT_FIT.backMm + INSERT_FIT.frontMm }, THICK = INSERT_BOARD.thicknessMm;

/** The room inside a drawer's box: between its sides, from its back to its front, and from its bottom to the top of its sides. */
export interface DrawerInside { readonly wide: number; readonly deep: number; readonly high: number }
/** A grid as it is cut: its size, its compartments across from the left, and its rows from the back to the front. */
export interface InsertGrid extends DrawerInside { readonly across: readonly number[]; readonly rows: readonly number[] }
export type InsertFit = { readonly ok: true; readonly grid: InsertGrid } | { readonly ok: false; readonly reason: string };

/** The length `n` equal compartments share, the dividers between them out of it. */
const shared = (length: number, n: number) => length - (n - 1) * THICK;
/** `length` in equal compartments of whole millimetres, `fewest` or more: as many as bring them nearest `aim` and leave none
 * under `least`. */
function parted(length: number, { least, aim }: InsertSplit, fewest: number): number[] {
  const each = (n: number) => shared(length, n) / n;
  let n = Math.max(fewest, Math.floor((length + THICK) / (aim + THICK)));
  if (Math.floor(each(n + 1)) >= least && aim - each(n + 1) <= each(n) - aim) n++;
  return shareMillimetres(shared(length, n), Array<number>(n).fill(1));
}

/** How deep a drawer has to be inside for its rows, how wide for its compartments, how high for its dividers. A divider each
 * way at the least: loose, they hold each other up. */
const need = ({ across, deep, front, height }: DrawerInsertDef): DrawerInside => ({
  wide: 2 * across.least + THICK + PLAY.wide,
  deep: deep.least + THICK + (front ?? deep).least + PLAY.deep,
  high: height.least + INSERT_FIT.underTopMm,
});
const LARGER = [['wide', 'wider'], ['deep', 'deeper'], ['high', 'higher']] as const;

/** The insert as it stands in a drawer with this room inside, or how much larger the drawer has to be for it. */
export function insertGrid(def: DrawerInsertDef, inside: DrawerInside): InsertFit {
  const least = need(def);
  for (const [side, larger] of LARGER) {
    const short = least[side] - inside[side];
    if (short > 1e-6) return { ok: false, reason: `Needs a drawer ${Math.ceil(short - 1e-6) / 10} cm ${larger}` };
  }
  const whole = (mm: number) => Math.floor(mm + 1e-6), wide = whole(inside.wide) - PLAY.wide, deep = whole(inside.deep) - PLAY.deep;
  const front = def.front && Math.min(def.front.aim, deep - THICK - def.deep.least);
  const rows = front === undefined ? parted(deep, def.deep, 2) : [...parted(deep - THICK - front, def.deep, 1), front];
  return { ok: true, grid: { wide, deep, high: Math.min(def.height.aim, whole(inside.high) - INSERT_FIT.underTopMm), across: parted(wide, def.across, 2), rows } };
}

/** A slot in a divider for the one crossing it: where along it, and how high from its lower edge. */
export interface DividerSlot { readonly from: number; readonly to: number; readonly bottom: number; readonly top: number }
/** One divider: which way it runs, where it stands along the other way (from the grid's left, or from its back), how long it is, and its slots. */
export interface InsertDivider { readonly runs: 'across' | 'deep'; readonly at: number; readonly length: number; readonly slots: readonly DividerSlot[] }

/** Where the dividers between `parts` begin. */
const between = (parts: readonly number[]) => parts.slice(0, -1).map((_, k) => parts.slice(0, k + 1).reduce((a, b) => a + b + THICK, 0) - THICK);
/** The dividers of a grid. Those across are slotted from the top and those front to back from below, so the second are pushed
 * down onto the first. */
export function insertDividers({ across, rows, wide, deep, high }: InsertGrid): InsertDivider[] {
  const x = between(across), z = between(rows), half = high / 2 + INSERT_FIT.lapMm;
  const slots = (at: readonly number[], up: Pick<DividerSlot, 'bottom' | 'top'>) => at.map(from => ({ from, to: from + THICK + INSERT_FIT.lapMm, ...up }));
  return [...z.map(at => ({ runs: 'across' as const, at, length: wide, slots: slots(x, { bottom: high - half, top: high }) })),
    ...x.map(at => ({ runs: 'deep' as const, at, length: deep, slots: slots(z, { bottom: 0, top: half }) }))];
}
