import type { StudioContext } from '../catalog/studio-context';
import { sectionAt, sectionInsides } from './cable-hole';
import { wardrobePanelThickness } from './carcass';
import { autoLeafCount, cabinetDoors, doorFit, type CabinetDoor } from './door-layout';
import type { EditorDesign } from './editor-design';
import { leafKey, parseLeafKey, resolveFronts, type LeafSettings } from './front-styles';
import { frontsKept, leavesOfSplitBay } from './fronts-kept';
import { sectionWidths } from './shape/wardrobe-shape';

type Leaves = Record<string, LeafSettings>;

/** The settings of bay `from` as those of bay `to`, `width` wide: a leaf count is made anew for the width, a leaf that is
 * no longer there takes its settings with it, and `keepRight` says whether a door still carries on over the bay to its right. */
function carried(settings: Leaves, from: number, to: number, width: number, reveal: number, keepRight: (row: number) => boolean, row?: number): Leaves {
  const out: Leaves = {};
  for (const [key, set] of Object.entries(settings)) {
    const at = parseLeafKey(key);
    if (!at || at.bay !== from || (row !== undefined && at.row !== row)) continue;
    const count = autoLeafCount(width, reveal), { join, ...own } = set;
    if (at.leaf !== undefined) { if (at.leaf < count) out[leafKey(to, at.row, at.leaf)] = own; continue; }
    const kept = (join ?? []).filter(side => side !== 'right' || keepRight(at.row));
    out[leafKey(to, at.row)] = { ...own, ...(set.leaves ? { leaves: count } : {}), ...(kept.length ? { join: kept } : {}) };
  }
  return out;
}
const covers = (door: CabinetDoor | undefined, bay: number) => !!door?.openings.some(o => o.bay === bay);

/**
 * The leaf settings of `before` once bay `bay` and the next are one, `after`: each bay after them keeps its own under its
 * new number, and the two joined have what closed them, a door before an open space and the left one's before the right
 * one's, with the leaves the new width needs. A door that carried on over the bay beside them still does.
 */
function leavesOfJoinedBays(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign, bay: number): Leaves {
  const { leaves: settings } = resolveFronts(studioCtx, before), { reveal } = doorFit(studioCtx, before), leaves: Leaves = {};
  const doors = cabinetDoors(studioCtx, before, sectionWidths(studioCtx, before)), width = sectionWidths(studioCtx, after)[bay]!;
  const doorAt = (b: number, row: number) => doors.find(d => d.openings.some(o => o.bay === b && o.row === row));
  const source = (row: number) => { const [l, r] = [doorAt(bay, row), doorAt(bay + 1, row)]; return !l || (l.of === 0 && !!r && r.of > 0) ? bay + 1 : bay; };
  for (const [key, set] of Object.entries(settings)) {
    const at = parseLeafKey(key);
    if (!at || at.bay === bay || at.bay === bay + 1) continue;
    const beside = at.bay === bay - 1 && set.join?.includes('right') && source(at.row) !== bay ? { ...set, join: set.join.filter(side => side !== 'right') } : set;
    leaves[leafKey(at.bay > bay ? at.bay - 1 : at.bay, at.row, at.leaf)] = beside;
  }
  const rows = new Set(doors.flatMap(d => d.openings).filter(o => o.bay === bay || o.bay === bay + 1).map(o => o.row));
  for (const row of rows) {
    const from = source(row), door = doorAt(from, row);
    Object.assign(leaves, carried(settings, from, bay, width, reveal, () => covers(door, bay + 2), row));
    if (from === bay && covers(door, bay + 2)) leaves[leafKey(bay, row)] = { ...leaves[leafKey(bay, row)], join: [...new Set([...leaves[leafKey(bay, row)]?.join ?? [], 'right' as const])] };
  }
  return leaves;
}

/** The leaf settings of `before` for the bays of `after`, laid out anew (another shape's sections, a plan of Auto design):
 * each has what closed the bay now where its middle is. A door over two bays is a door on each. */
function leavesByPlace(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): Leaves {
  const { leaves: settings } = resolveFronts(studioCtx, before), { reveal } = doorFit(studioCtx, before), stock = wardrobePanelThickness(studioCtx, before);
  const doors = cabinetDoors(studioCtx, before, sectionWidths(studioCtx, before)), was = sectionInsides(sectionWidths(studioCtx, before), stock);
  return Object.assign({}, ...sectionInsides(sectionWidths(studioCtx, after), wardrobePanelThickness(studioCtx, after)).map(({ x0, x1 }, bay) => {
    const at = sectionAt(was, (x0 + x1) / 2), lead = doors.find(d => covers(d, at));
    // Behind a door from the bay to its left it has no settings of its own: that door's are this one's.
    return carried(settings, lead?.bay ?? at, bay, x1 - x0, reveal, () => false);
  }));
}

/** What the command did to the bays: split bay `split`, made `joined` and the next one, or laid them out anew. */
export type BayChange = { readonly split: number } | { readonly joined: number } | 'anew';

/**
 * Hangs the fronts of `before` on `after`, whose bays are others: its doors go with their bays, as the bays open to the floor
 * and the cable holes do. Without this a door is left on a bay that is gone, which no saved design may hold, or stands on
 * the bay that took its number. A bay split by hand (bay-split-commands.ts) and boards put in or out (fronts-kept.ts) are the same rule.
 */
export function hangOnBays(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign, change: BayChange): void {
  if (!before.fronts?.leaves || before.n === after.n) return;
  if (change !== 'anew') {
    after.fronts = { ...after.fronts, leaves: 'split' in change ? leavesOfSplitBay(studioCtx, before, after, change.split) : leavesOfJoinedBays(studioCtx, before, after, change.joined) };
    return;
  }
  // The doors are hung on the bays while they are empty, then kept as the plan's boards go in behind them.
  const bare = { ...after, secs: after.secs.map(() => []), dividers: [], fronts: { ...after.fronts, leaves: leavesByPlace(studioCtx, before, after) } };
  after.fronts = frontsKept(studioCtx, bare, { ...after, fronts: bare.fronts }).fronts;
}
