import type { StudioContext } from '../catalog/studio-context';
import { fittingFrontSpaces } from '../kitchen/fitting-fronts';
import { joinsWithin } from './door-groups';
import { autoLeafCount, cabinetDoors, doorFit, doorJoinAcross, doorSpaces, type CabinetDoor, type DoorOpening } from './door-layout';
import { sizeProblem } from './door-shaping';
import type { EditorDesign } from './editor-design';
import { leafKey, parseLeafKey, resolveFronts, type LeafSettings } from './front-styles';
import { sectionWidths } from './shape/wardrobe-shape';
import { slides } from './sliding-doors';

/** Under this two edges meet, cm. */
const TOUCH = .05;
const overlap = (a: DoorOpening, b: DoorOpening) => a.bay === b.bay && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > TOUCH && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > TOUCH;
const first = (a: DoorOpening, b: DoorOpening) => a.bay - b.bay || a.row - b.row;
const across = (list: readonly DoorOpening[]) => Math.max(...list.map(o => o.x1)) - Math.min(...list.map(o => o.x0));

/**
 * The fronts of `before` on `after`, the same piece with boards put in, taken out or made longer or shorter: a door stays
 * as it was hung, whatever goes on behind it (the owner, 2026-12-22). A door is saved by the spaces it covers, and a board
 * makes two spaces of one, so every door is joined again over the spaces now inside it with its settings on the lowest of
 * them, a fitting's hung front (numbered after the doors) keeps its own, and a space left open stays open in each of its
 * parts. Where a board between two doors is gone one space is left: the lower door closes it, or the only one there was.
 */
export function frontsKept<T extends EditorDesign>(studioCtx: StudioContext, before: EditorDesign, after: T): T {
  const widths = sectionWidths(studioCtx, before), now = sectionWidths(studioCtx, after);
  // Other bays are other doors: the command that changes them says what they get.
  if (widths.length !== now.length || widths.some((w, i) => Math.abs(w - now[i]!) > TOUCH)) return after;
  const doors = cabinetDoors(studioCtx, before, widths), was = doors.flatMap(d => d.openings), spaces = doorSpaces(studioCtx, after, widths);
  const { leaves: settings, openByDefault } = resolveFronts(studioCtx, before), leaves: Record<string, LeafSettings> = {};
  const doorOf = new Map<DoorOpening, CabinetDoor>(doors.flatMap(d => d.openings.map(o => [o, d] as const)));
  /** The space each one now was part of: with a door before one without, the lowest first. */
  const from = new Map(spaces.map(n => [n, was.filter(o => overlap(o, n)).sort((a, b) => Number(doorOf.get(b)!.of > 0) - Number(doorOf.get(a)!.of > 0) || first(a, b))[0]] as const));
  /** Everything set on space `o` and its leaves, on space `to`: its joins are made anew. */
  const carry = (o: DoorOpening, to: DoorOpening) => {
    for (const [key, set] of Object.entries(settings)) {
      const at = parseLeafKey(key), { join: _join, ...own } = set;
      if (at?.bay === o.bay && at.row === o.row) leaves[leafKey(to.bay, to.row, at.leaf)] ??= own;
    }
  };
  const hung = before.doors !== 'none' && !slides(before), reach = doorJoinAcross(studioCtx, after);
  for (const door of doors) {
    const members = spaces.filter(n => { const o = from.get(n); return o && doorOf.get(o) === door; }).sort(first), lead = members[0];
    if (!lead) continue;
    carry(door, lead);
    for (const o of door.openings) { const to = members.find(n => from.get(n) === o); if (to) carry(o, to); }
    if (!hung) continue;
    if (door.of === 0) { if (!openByDefault) for (const n of members) leaves[leafKey(n.bay, n.row)] = { ...leaves[leafKey(n.bay, n.row)], leaves: 0 }; continue; }
    const key = leafKey(lead.bay, lead.row), wide = across(members), grown = Math.abs(wide - across(door.openings)) > TOUCH;
    // Wider than it was, as where a partition beside it is gone: the leaves its new width needs.
    if (grown && leaves[key]?.leaves) leaves[key] = { ...leaves[key], leaves: autoLeafCount(wide, doorFit(studioCtx, after).reveal) };
    if (members.length > 1 && members.length !== door.openings.length && grown && sizeProblem(studioCtx, after, members)) continue;
    for (const n of members) {
      const join = joinsWithin(members, n, reach);
      if (join.length) leaves[leafKey(n.bay, n.row)] = { ...leaves[leafKey(n.bay, n.row)], join };
    }
  }
  const own = fittingFrontSpaces(studioCtx, before, widths), fronts = fittingFrontSpaces(studioCtx, after, widths);
  for (const o of own) { const to = fronts.find(n => n.part === o.part && overlap(o, n)); if (to) carry(o, to); }
  return { ...after, fronts: { ...after.fronts, leaves } };
}

/**
 * The leaf settings of `before` once bay `bay` is two bays: each bay after it keeps its own under its new number, and
 * what closed the bay closes both halves, each with the leaves its width needs (a pair becomes a door on each half, hung
 * on the side its leaf was, its leaves' own settings with them); a bay left open is open in both. A door over this bay
 * and the one beside it is one door still, over both halves. `after` has the new bays.
 */
export function leavesOfSplitBay(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign, bay: number): Record<string, LeafSettings> {
  const { leaves: settings } = resolveFronts(studioCtx, before), leaves: Record<string, LeafSettings> = {};
  const { reveal } = doorFit(studioCtx, before), widths = sectionWidths(studioCtx, after), doors = cabinetDoors(studioCtx, before, sectionWidths(studioCtx, before));
  const wider = (door: CabinetDoor | undefined) => !!door?.openings.some(o => o.bay !== bay);
  for (const [key, set] of Object.entries(settings)) {
    const at = parseLeafKey(key);
    if (!at) continue;
    if (at.bay !== bay) { leaves[leafKey(at.bay > bay ? at.bay + 1 : at.bay, at.row, at.leaf)] = set; continue; }
    const door = doors.find(d => d.openings.some(o => o.bay === bay && o.row === at.row)), of = door?.of ?? 1, inLeft = Math.ceil(of / 2);
    if (wider(door)) { leaves[key] = set; continue; }
    for (const half of [0, 1]) {
      const count = set.leaves ? autoLeafCount(widths[bay + half]!, reveal) : set.leaves;
      if (at.leaf === undefined) leaves[leafKey(bay + half, at.row)] = count ? { ...set, leaves: count, ...(of > 1 && count === 1 ? { hinge: half ? 'right' : 'left' } : {}) } : set;
      // A leaf of a pair goes to the half it closed; a single leaf's settings are both halves'.
      else if (of < 2) leaves[leafKey(bay + half, at.row, 0)] = set;
      else if ((at.leaf >= inLeft) === (half === 1)) leaves[leafKey(bay + half, at.row, at.leaf - half * inLeft)] = set;
    }
  }
  for (const o of doors.filter(wider).flatMap(d => d.openings).filter(o => o.bay === bay)) {
    const [left, right] = [leafKey(bay, o.row), leafKey(bay + 1, o.row)], join = settings[left]?.join ?? [];
    leaves[left] = { ...leaves[left], join: [...new Set([...join, 'right' as const])] };
    if (join.length) leaves[right] = { join };
  }
  return leaves;
}

/** Whether a change put boards in, took them out or moved them: its fronts are then kept (frontsKept). */
export const boardsChanged = (before: Pick<EditorDesign, 'dividers'>, after: Pick<EditorDesign, 'dividers'>): boolean =>
  JSON.stringify(before.dividers ?? []) !== JSON.stringify(after.dividers ?? []);
