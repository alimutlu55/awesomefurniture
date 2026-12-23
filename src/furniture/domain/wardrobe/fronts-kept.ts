import { type LeafSettings, MAX_LEAVES } from '../../../design/domain/wardrobe/front-settings';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { fittingFrontSpaces } from '../kitchen/fitting-fronts';
import { wardrobePanelThickness } from './carcass';
import type { DoorColumns } from './door-columns';
import { joinsWithin, rectangular } from './door-groups';
import { cabinetDoors, cabinetOpenings, doorJoinAcross, doorSpaces, type CabinetDoor, type DoorOpening } from './door-layout';
import { autoLeafCount, doorTop } from './door-leaf';
import { doorFit } from './door-fit';
import { sizeProblem } from './door-shaping';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { leafKey, parseLeafKey, resolveFronts } from './front-styles';
import { HINGE_LEAST_EDGE } from './hinge-rules';
import { sectionWidths } from './shape/wardrobe-shape';
import { slides } from './sliding-doors';

/** Under this two edges meet, cm. */
const TOUCH = .05;
const overlap = (a: DoorOpening, b: DoorOpening) => a.bay === b.bay && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > TOUCH && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > TOUCH;
const first = (a: DoorOpening, b: DoorOpening) => a.bay - b.bay || a.row - b.row;
const across = (list: readonly DoorOpening[]) => Math.max(...list.map(o => o.x1)) - Math.min(...list.map(o => o.x0));

/** Where what stood in a bay of `before` stands in `after`, the same bays made wider or narrower: a side stays a side, and
 * the rest keeps its distance from the left, as the boards do (sizing-commands.ts). */
function movedWith(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): <T extends Pick<DoorOpening, 'bay' | 'x0' | 'x1'>>(o: T) => T {
  const sides = (d: EditorDesign) => { const stock = wardrobePanelThickness(studioCtx, d); let x = stock; return sectionWidths(studioCtx, d).map(w => { const left = x; x += w + stock; return { left, right: left + w }; }); };
  const was = sides(before), now = sides(after);
  const at = (bay: number, x: number) => {
    const from = was[bay]!, to = now[bay]!, off = x - from.left;
    return x >= from.right - TOUCH ? to.right + x - from.right : off <= TOUCH ? to.left + off : Math.min(to.left + off, to.right);
  };
  return o => ({ ...o, x0: at(o.bay, o.x0), x1: at(o.bay, o.x1) });
}
/** A space as far up as the piece goes over it: what stood over a new, lower top stands nowhere now. */
const underTop = (studioCtx: StudioContext, design: EditorDesign) => (o: DoorOpening): DoorOpening =>
  Number.isFinite(o.y1) ? o : { ...o, y1: Math.max(...doorTop(studioCtx, design, o.x0, o.x1).map(p => p.y)) };
/** The doors that close `members` between them where no one door can: each over the most spaces that make a rectangle a door
 * hangs on, from the lowest. */
function doorsOver(studioCtx: StudioContext, design: EditorDesign, members: readonly DoorOpening[], reach: number): DoorOpening[][] {
  const out: DoorOpening[][] = [];
  for (let left = [...members]; left.length; left = left.filter(m => !out.at(-1)!.includes(m))) {
    const lead = left[0]!, within = (x1: number, y1: number) => left.filter(m => m.x0 > lead.x0 - TOUCH && m.y0 > lead.y0 - TOUCH && m.x1 < x1 + TOUCH && m.y1 <= y1 + TOUCH);
    const sets = left.flatMap(r => left.map(t => within(r.x1, t.y1))).filter(set => set.length > 1 && set.includes(lead) && rectangular(set, reach) && !sizeProblem(studioCtx, design, set));
    out.push(sets.sort((a, b) => b.length - a.length)[0] ?? [lead]);
  }
  return out;
}

/**
 * The fronts of `before` on `after`, the same piece made another size or its boards put in, taken out or moved: a door stays
 * as it was hung, whatever goes on behind it (the owner, 2026-12-22). A door is saved by the spaces it covers, and a board
 * makes two spaces of one, so every door is joined again over the spaces now inside it with its settings on the lowest of
 * them, a fitting's hung front (numbered after the doors) keeps its own, and a space left open stays open in each of its
 * parts. Where a board between two doors is gone one space is left: the lower door closes it, or the only one there was; two
 * side by side that one space now lies across are the two leaves of one door. Where the spaces a door closed are no longer
 * one rectangle a door can hang on, the fewest doors that can close them between them: none is left open that was closed.
 * `columns`: which uprights parted the doors when `before` was hung (columnsKept).
 */
export function frontsKept<T extends EditorDesign>(studioCtx: StudioContext, before: EditorDesign, after: T, columns?: DoorColumns): T {
  const widths = sectionWidths(studioCtx, before), now = sectionWidths(studioCtx, after);
  // Other bays are other doors: the command that changes them says what they get.
  if (widths.length !== now.length) return after;
  const moved = movedWith(studioCtx, before, after), spaces = doorSpaces(studioCtx, after, now);
  const hungAs = cabinetDoors(studioCtx, before, widths, columns).map(d => ({ ...moved(d), openings: d.openings.map(moved) })), pairs = pairedOver(studioCtx, after, hungAs, spaces);
  const doors = hungAs.flatMap(d => { const pair = pairs.find(p => p.includes(d)); return !pair ? [d] : pair[0] === d ? [asPair(pair)] : []; }), was = doors.flatMap(d => d.openings);
  const { leaves: settings, openByDefault } = resolveFronts(studioCtx, before), leaves: Record<string, LeafSettings> = {};
  const doorOf = new Map<DoorOpening, CabinetDoor>(doors.flatMap(d => d.openings.map(o => [o, d] as const)));
  /** The space each one now was part of: with a door before one without, the lowest first. What a lower top leaves of a
   * door's space is no door's when two hinges have no edge there. */
  const from = new Map(spaces.map(n => {
    const now = underTop(studioCtx, after)(n), left = (o: DoorOpening) => Math.min(o.y1, now.y1) - Math.max(o.y0, now.y0);
    const claim = (o: DoorOpening) => !doorOf.get(o)!.of ? 1 : left(o) > Math.min(HINGE_LEAST_EDGE, o.y1 - o.y0) - TOUCH ? 2 : 0;
    return [n, was.filter(o => overlap(o, now)).sort((a, b) => claim(b) - claim(a) || first(a, b))[0]] as const;
  }));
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
    const grown = Math.abs(across(members) - across(door.openings)) > TOUCH, reveal = doorFit(studioCtx, after).reveal;
    const whole = members.length < 2 || rectangular(members, reach) && !(members.length !== door.openings.length && grown && sizeProblem(studioCtx, after, members));
    const doorsNow = whole || !hung || !door.of ? [members] : doorsOver(studioCtx, after, members, reach);
    // Every door made of this one is made as it was: its settings before those its other spaces carry.
    for (const over of doorsNow) carry(door, over[0]!);
    for (const o of door.openings) { const to = members.find(n => from.get(n) === o); if (to) carry(o, to); }
    const second = pairs.find(p => p[0]!.bay === door.bay && p[0]!.row === door.row)?.[1];
    if (second) {
      const { join: _join, leaves: _leaves, ...own } = { ...settings[leafKey(second.bay, second.row)], ...settings[leafKey(second.bay, second.row, 0)] };
      leaves[leafKey(lead.bay, lead.row)] = { ...leaves[leafKey(lead.bay, lead.row)], leaves: MAX_LEAVES };
      if (Object.keys(own).length) leaves[leafKey(lead.bay, lead.row, 1)] = own;
    }
    if (!hung) continue;
    if (door.of === 0) { if (!openByDefault) for (const n of members) leaves[leafKey(n.bay, n.row)] = { ...leaves[leafKey(n.bay, n.row)], leaves: 0 }; continue; }
    for (const over of doorsNow) {
      const key = leafKey(over[0]!.bay, over[0]!.row), wide = across(over);
      // Another width than it was, as where a partition beside it is gone: the leaves its new width needs.
      if (Math.abs(wide - across(door.openings)) > TOUCH && (!whole || leaves[key]?.leaves)) leaves[key] = { ...leaves[key], leaves: autoLeafCount(wide, reveal) };
      for (const n of over) {
        const join = joinsWithin(over, n, reach);
        if (join.length) leaves[leafKey(n.bay, n.row)] = { ...leaves[leafKey(n.bay, n.row)], join };
      }
    }
  }
  const own = fittingFrontSpaces(studioCtx, before, widths, columns).map(moved), fronts = fittingFrontSpaces(studioCtx, after, now);
  for (const o of own) { const to = fronts.find(n => n.part === o.part && overlap(o, n)); if (to) carry(o, to); }
  return { ...after, fronts: { ...after.fronts, leaves } };
}

/** The doors of one leaf each, side by side, that one of `spaces` now lies across: together they close it as a pair, where all
 * they closed is one rectangle a pair can hang on. */
function pairedOver(studioCtx: StudioContext, after: EditorDesign, doors: readonly CabinetDoor[], spaces: readonly DoorOpening[]): [CabinetDoor, CabinetDoor][] {
  const top = underTop(studioCtx, after), over = (d: CabinetDoor, n: DoorOpening) => d.openings.some(o => overlap(o, top(n))), out: [CabinetDoor, CabinetDoor][] = [];
  for (const n of spaces) {
    const [a, b, more] = doors.filter(d => d.of > 0 && over(d, n)).sort((p, q) => p.x0 - q.x0);
    if (!a || !b || more || a.of + b.of !== MAX_LEAVES || a.x1 > b.x0 + TOUCH || out.some(p => p.includes(a) || p.includes(b))) continue;
    const members = spaces.filter(q => over(a, q) || over(b, q));
    if (rectangular(members, doorJoinAcross(studioCtx, after)) && !sizeProblem(studioCtx, after, members)) out.push([a, b]);
  }
  return out;
}
const asPair = ([a, b]: readonly [CabinetDoor, CabinetDoor]): CabinetDoor => ({ ...a, x1: b.x1, y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), of: MAX_LEAVES, openings: [...a.openings, ...b.openings] });

/** Whether an upright that stops short of the floor or the top parts this piece's doors, and it has any set: such a piece is
 * saved saying so (`dividersPartDoors`), since a design saved before they did reads its doors another way (door-columns.ts). */
export function dividersPartDoors(studioCtx: StudioContext, design: EditorDesign): boolean {
  if (design.doors === 'none' && !Object.keys(design.fronts?.leaves ?? {}).length || !design.dividers.some(d => d.orientation === 'vertical')) return false;
  const widths = sectionWidths(studioCtx, design);
  return doorSpaces(studioCtx, design, widths).length !== doorSpaces(studioCtx, design, widths, 'full height').length;
}

/** A piece saved before such uprights parted its doors, its doors as they were hung then. */
export const columnsKept = <T extends EditorDesign>(studioCtx: StudioContext, design: T): T => frontsKept(studioCtx, design, design, 'full height');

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

/** Whether a change left the doors reading another way than they were hung, whatever made it (a board put in, moved or taken
 * out, a drawer a divider stood on taken away, a lower top): their numbers stand for other spaces, or the spaces one is
 * joined over no longer make a door. Its fronts are then kept (frontsKept). Other bays are the command's. */
export function doorsReadAnew(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): boolean {
  const widths = sectionWidths(studioCtx, before), now = sectionWidths(studioCtx, after);
  if (widths.length !== now.length) return false;
  const was = cabinetOpenings(studioCtx, before, widths).map(movedWith(studioCtx, before, after)), are = cabinetOpenings(studioCtx, after, now).map(underTop(studioCtx, after));
  const doors = (d: EditorDesign, w: readonly number[]) => cabinetDoors(studioCtx, d, w).map(q => q.openings.map(o => leafKey(o.bay, o.row)).join()).join(';');
  // Read with the settings they were hung with: a command that sets doors is not one that disturbs them.
  return was.length !== are.length || was.some((o, i) => !overlap(o, are[i]!)) || doors(before, widths) !== doors({ ...after, fronts: before.fronts }, now);
}
