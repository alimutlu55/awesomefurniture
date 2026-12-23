import { type DesignFronts, type DoorJoin, type LeafSettings, MAX_LEAVES } from '../../../design/domain/wardrobe/front-settings';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { wardrobePanelThickness } from './carcass';
import { coverProblem } from './door-contents';
import { groupOf } from './door-groups';
import { cabinetDoors, type CabinetDoor } from './door-layout';
import { DOOR_LIMITS, autoLeafCount } from './door-leaf';
import { doorFit } from './door-fit';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { leafKey, parseLeafKey, resolveFronts } from './front-styles';
import { frontsKept, leavesOfSplitBay } from './fronts-kept';
import { sectionWidths } from './shape/wardrobe-shape';

/** A section's inside, from where to where across the piece. */
interface Inside { readonly x0: number; readonly x1: number }
/** The section `x` is in, by its place from the left, or the nearest one: the left one where `x` is on a partition. */
function sectionAt(sections: readonly Inside[], x: number): number {
  const off = (bay: Inside) => Math.max(0, bay.x0 - x, x - bay.x1);
  return sections.reduce((near, bay, i) => off(bay) < off(sections[near]!) - .11 ? i : near, 0);
}
/** Each section's inside, from the piece's left face: `widths` between uprights `stock` thick. Centimetres. */
const sectionInsides = (widths: readonly number[], stock: number): Inside[] => {
  let x = stock;
  return widths.map(width => { const x0 = x; x += width + stock; return { x0, x1: x0 + width }; });
};

type Leaves = Record<string, LeafSettings>;
type Space = { readonly bay: number; readonly row: number };
const first = (a: Space, b: Space) => a.bay - b.bay || a.row - b.row;
const covers = (door: CabinetDoor | undefined, bay: number) => !!door?.openings.some(o => o.bay === bay);
const tooWide = (width: number, leaves: number, reveal: number) => (width - (leaves - 1) * reveal) / leaves > DOOR_LIMITS.width + 1e-9;
const insides = (studioCtx: StudioContext, design: EditorDesign) => sectionInsides(sectionWidths(studioCtx, design), wardrobePanelThickness(studioCtx, design));

/** Sets in `leaves` the door on space `to`, `width` wide, as `settings` had the door of `of` leaves on space `from`: with the
 * leaves its width needs, where it had a count of its own. A pair made of one door is made on both leaves as the one was; a
 * leaf that is no longer there takes its settings with it. What `to` is joined with stays. */
function setDoor(leaves: Leaves, to: Space, settings: Leaves, from: Space, of: number, width: number, reveal: number): void {
  const { join: _join, ...door } = settings[leafKey(from.bay, from.row)] ?? {}, { hinge: _hinge, ...look } = settings[leafKey(from.bay, from.row, 0)] ?? {};
  const count = (door.type ?? 'hinged') === 'hinged' ? autoLeafCount(width, reveal) : 1, paired = of === 1 && count > 1, key = leafKey(to.bay, to.row), join = leaves[key]?.join;
  leaves[key] = { ...door, ...(door.leaves ? { leaves: count } : {}), ...(paired ? look : {}), ...(join ? { join } : {}) };
  for (let n = 0; n < MAX_LEAVES; n++) {
    const own = paired || n >= count ? undefined : settings[leafKey(from.bay, from.row, n)], leaf = leafKey(to.bay, to.row, n);
    if (own) leaves[leaf] = own; else delete leaves[leaf];
  }
}
const setJoin = (leaves: Leaves, { bay, row }: Space, join: readonly DoorJoin[]) => {
  const { join: _join, ...own } = leaves[leafKey(bay, row)] ?? {};
  leaves[leafKey(bay, row)] = { ...own, ...(join.length ? { join: [...new Set(join)] } : {}) };
};

/**
 * The leaf settings of `before` once bay `bay` and the next are one, `after`: each bay after them keeps its own under its
 * new number, and the two joined have what closed them, a door before an open space and the left one's before the right
 * one's, with the leaves the new width needs. A door that carried on over the bay beside them still does; where it is not
 * the one the joined bay keeps, it closes the bays it has left.
 */
function leavesOfJoinedBays(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign, bay: number): Leaves {
  const { leaves: settings } = resolveFronts(studioCtx, before), { reveal } = doorFit(studioCtx, before), leaves: Leaves = {}, now = insides(studioCtx, after);
  const doors = cabinetDoors(studioCtx, before, sectionWidths(studioCtx, before)), numbered = (b: number) => b > bay ? b - 1 : b;
  const doorAt = (b: number, row: number) => groupOf(doors, b, row);
  const source = (row: number) => { const [l, r] = [doorAt(bay, row), doorAt(bay + 1, row)]; return !l || (l.of === 0 && !!r && r.of > 0) ? bay + 1 : bay; };
  /** How wide a door over these spaces is between the uprights beside it now. */
  const wide = (spaces: readonly Space[]) => now[numbered(Math.max(...spaces.map(o => o.bay)))]!.x1 - now[numbered(Math.min(...spaces.map(o => o.bay)))]!.x0;
  for (const [key, set] of Object.entries(settings)) {
    const at = parseLeafKey(key);
    if (!at || at.bay === bay || at.bay === bay + 1) continue;
    const beside = at.bay === bay - 1 && set.join?.includes('right') && source(at.row) !== bay ? { ...set, join: set.join.filter(side => side !== 'right') } : set;
    leaves[leafKey(numbered(at.bay), at.row, at.leaf)] = beside;
  }
  for (const row of new Set(doors.flatMap(d => d.openings).filter(o => o.bay === bay || o.bay === bay + 1).map(o => o.row))) {
    const from = { bay: source(row), row }, door = doorAt(from.bay, row), right = doorAt(bay + 1, row), to = { bay, row };
    if (door) setDoor(leaves, to, settings, from, door.of, wide(door.openings), reveal);
    setJoin(leaves, to, [...(settings[leafKey(from.bay, row)]?.join ?? []).filter(side => side !== 'right'), ...(covers(door, bay + 2) ? ['right' as const] : [])]);
    if (right === door || right?.bay !== bay + 1 || right.row !== row || !covers(right, bay + 2)) continue;
    const left = right.openings.filter(o => o.bay > bay + 1).sort(first), lead = left[0]!;
    setDoor(leaves, { bay: numbered(lead.bay), row: lead.row }, settings, right, right.of, wide(left), reveal);
  }
  return leaves;
}

/** The leaf settings of `before` for the bays of `after`, laid out anew (another shape's sections, a plan of Auto design):
 * each has what closed the bay now where its middle is, from the floor. A door over two bays is a door on each. */
function leavesByPlace(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): Leaves {
  const { leaves: settings } = resolveFronts(studioCtx, before), { reveal } = doorFit(studioCtx, before), leaves: Leaves = {};
  const doors = cabinetDoors(studioCtx, before, sectionWidths(studioCtx, before)), spaces = doors.flatMap(d => d.openings).sort(first), was = insides(studioCtx, before);
  insides(studioCtx, after).forEach(({ x0, x1 }, bay) => {
    const at = sectionAt(was, (x0 + x1) / 2), space = spaces.find(o => o.bay === at), door = space && groupOf(doors, at, space.row);
    if (door) setDoor(leaves, { bay, row: 0 }, settings, door, door.of, x1 - x0, reveal);
  });
  return leaves;
}

/** Hangs again each door of `design` that is too wide now for the leaves it has: the bays share the piece's width anew, so
 * a door nobody touched may be wider than it was. It gets the leaves its width needs; one over several bays and too wide for
 * a pair is a door on each of them, made as it was. The door is measured, which is wider than its bay by the uprights it
 * stands on. */
function hangTrue(studioCtx: StudioContext, design: EditorDesign): void {
  const { reveal } = doorFit(studioCtx, design), widths = sectionWidths(studioCtx, design), leaves: Leaves = { ...design.fronts?.leaves };
  for (const door of cabinetDoors(studioCtx, design, widths)) {
    const was = { ...leaves }, wide = door.x1 - door.x0, bays = [...new Set(door.openings.map(o => o.bay))];
    if (!door.of || !tooWide(wide, door.of, reveal) || (was[leafKey(door.bay, door.row)]?.type ?? 'hinged') !== 'hinged') continue;
    if (bays.length === 1 || !tooWide(wide, MAX_LEAVES, reveal)) { setDoor(leaves, door, was, door, door.of, wide, reveal); continue; }
    for (const o of door.openings) setJoin(leaves, o, (was[leafKey(o.bay, o.row)]?.join ?? []).filter(side => side !== 'right'));
    for (const bay of bays) {
      const own = door.openings.filter(o => o.bay === bay), lead = own[0]!;
      setDoor(leaves, lead, was, door, door.of, Math.max(...own.map(o => o.x1)) - Math.min(...own.map(o => o.x0)), reveal);
      // A bay that only drawers with fronts of their own fill takes no door by itself.
      if (coverProblem(studioCtx, design, widths, own)) leaves[leafKey(lead.bay, lead.row)] = { ...leaves[leafKey(lead.bay, lead.row)], leaves: 0 };
    }
  }
  design.fronts = { ...design.fronts, leaves };
}

/** What the command did to the bays: split bay `split`, made `joined` and the next one, or laid them out anew. */
export type BayChange = { readonly split: number } | { readonly joined: number } | 'anew';

/** The fixed fronts at the top of the bays, each under its bay's new number: on both halves of a bay split, on two joined
 * where either had one. Bays laid out anew keep theirs by number. */
function fixedTopOnBays(was: NonNullable<DesignFronts['fixedTop']>, change: BayChange): NonNullable<DesignFronts['fixedTop']> {
  if (change === 'anew') return was;
  const split = (bay: number, at: number) => bay < at ? [bay] : bay === at ? [bay, bay + 1] : [bay + 1], joined = (bay: number, at: number) => [bay > at ? bay - 1 : bay];
  return Object.fromEntries(Object.entries(was).flatMap(([bay, down]) => ('split' in change ? split(Number(bay), change.split) : joined(Number(bay), change.joined)).map(now => [now, down])));
}

/**
 * Hangs the fronts of `before` on `after`, whose bays are others: its doors go with their bays, as the bays open to the floor
 * do. Without this a door is left on a bay that is gone, which no saved design may hold, or stands on the bay that took its
 * number. A bay split by hand (bay-split.ts) and boards put in or out (fronts-kept.ts) are the same rule.
 * No door is left wider than it hangs true (hangTrue); as many bays laid out anew keep their doors by number.
 */
export function hangOnBays(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign, change: BayChange): void {
  if (before.fronts?.fixedTop) after.fronts = { ...after.fronts, fixedTop: fixedTopOnBays(before.fronts.fixedTop, change) };
  if (!before.fronts?.leaves) return;
  if (change !== 'anew') {
    after.fronts = { ...after.fronts, leaves: 'split' in change ? leavesOfSplitBay(studioCtx, before, after, change.split) : leavesOfJoinedBays(studioCtx, before, after, change.joined) };
  } else if (before.n !== after.n) {
    // The doors are hung on the bays while they are empty, then kept as the plan's boards go in behind them.
    const bare = { ...after, secs: after.secs.map(() => []), dividers: [], fronts: { ...after.fronts, leaves: leavesByPlace(studioCtx, before, after) } };
    after.fronts = frontsKept(studioCtx, bare, { ...after, fronts: bare.fronts }).fronts;
  }
  hangTrue(studioCtx, after);
}
