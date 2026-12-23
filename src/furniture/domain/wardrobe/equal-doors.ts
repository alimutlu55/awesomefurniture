import { MAX_LEAVES } from '../../../design/domain/wardrobe/front-settings';
import { shareMillimetres, toMm } from '../../../basics/domain/geometry/millimetres';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { recutToFaces } from '../make/panel-thickness';
import { interiorFloorOf, wardrobeDividerThickness } from './carcass';
import { itemName } from './catalog.js';
import { cabinetDoorLeaves, cabinetDoors, doorLeafCount, type CabinetDoor } from './door-layout';
import { autoLeafCount, DOOR_LIMITS } from './door-leaf';
import { doorFit } from './door-fit';
import type { EditorDesign, EditorDivider } from '../../../design/domain/wardrobe/editor-design';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { leafKey, resolveFronts } from './front-styles';
import { itemWidthIn, railFacing } from './interior-values';
import { MIN_CUT_BOARD } from './shape/angle-cut';
import { sectionOrigins, sectionWidths } from './shape/wardrobe-shape';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Doors of equal width. An end door covers the whole edge of the piece's side, a middle one half of each partition beside
 * it, so bays alike inside do not show doors alike. A workshop sets out the leaves first, equal across the whole front,
 * and stands the partitions where they meet. So does this: the doors are read as they are cut (cabinetDoors), what each
 * leaf is short of or over their common width is moved between the bays in whole millimetres, and the boards and fittings
 * behind them are recut to the bays (recutToFaces). A door's width is that of the bays behind it and a part its
 * overlay and gap give it, which no bay changes, so no width of a door is worked out here a second time.
 *
 * Whether doors are equal is read from the doors and never saved.
 */
type Placed = Pick<EditorDesign, 'wt' | 'secs' | 'dividers'>;
/** With the doors' settings, where equal doors hang with other leaves than the piece had. */
type PlacedDoors = Placed & Pick<EditorDesign, 'fronts'>;
/** A way to equal doors: what each clear width gives or takes, and the leaves each door is then hung with. */
interface Way { readonly by: readonly number[]; readonly counts: readonly number[] }
export type EqualDoors =
  /** The doors are equal as they stand. */
  | { readonly equal: true }
  /** What the piece takes for equal doors, how many leaves are then that wide, and how wide (cm). */
  | { readonly equal: false; readonly placed: PlacedDoors; readonly leaves: number; readonly width: number }
  /** Why they cannot be, in words for the person. */
  | { readonly refused: string };

/** Leaves this much apart are equal: a millimetre, the least a bay is made wider or narrower by. Centimetres. */
const ALIKE = .1 + 1e-4;
/** Two lines across the front that meet doors as wide in all, but for the gaps and partitions between them: less than any
 * door is wide. Centimetres. */
const SEAMS = 10;
/** To a hundredth of a millimetre, without floating-point drift. */
const cm = (n: number) => Math.round(n * 1000) / 1000;
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const wide = (door: { readonly x0: number; readonly x1: number }) => door.x1 - door.x0;
const isHinged = (studioCtx: StudioContext, design: EditorDesign) => {
  const { leaves } = resolveFronts(studioCtx, design);
  return (door: { readonly bay: number; readonly row: number }) => (leaves[leafKey(door.bay, door.row)]?.type ?? 'hinged') === 'hinged';
};

/**
 * The hinged doors that stand side by side across the piece. Where doors stand one over another, they are the ones a line
 * across the front meets: the line that meets the most of its width, then the largest doors; and in the bays it meets none
 * in, those the next such line does. A bay left open, or closed by a flap or a fixed panel alone, has none.
 */
function doorsAcross(studioCtx: StudioContext, design: EditorDesign): CabinetDoor[] {
  const top = (d: CabinetDoor) => Math.min(d.y1, design.h), across: CabinetDoor[] = [];
  const met = (doors: readonly CabinetDoor[]) => sum(doors.map(wide)), face = (doors: readonly CabinetDoor[]) => sum(doors.map(d => wide(d) * (top(d) - d.y0)));
  let rest = cabinetDoors(studioCtx, design, sectionWidths(studioCtx, design)).filter(d => d.of > 0 && top(d) > d.y0 && isHinged(studioCtx, design)(d));
  while (rest.length) {
    const lines = rest.map(d => (d.y0 + top(d)) / 2).map(y => rest.filter(d => d.y0 < y && top(d) > y));
    across.push(...lines.reduce((best, line) => met(line) > met(best) + SEAMS || met(line) > met(best) - SEAMS && face(line) > face(best) + 1e-6 ? line : best));
    rest = rest.filter(d => !across.some(a => a.x0 < d.x1 && a.x1 > d.x0));
  }
  return across.sort((a, b) => a.x0 - b.x0);
}

/** The width of each leaf of these doors, a gap apart in a pair. */
const leafWidths = (studioCtx: StudioContext, design: EditorDesign, doors: readonly CabinetDoor[]) => {
  const gap = doorFit(studioCtx, design).reveal;
  return doors.map(d => (wide(d) - (d.of - 1) * gap) / d.of);
};
const alike = (widths: readonly number[]) => Math.max(...widths) - Math.min(...widths) <= ALIKE;

/** Whether the piece's hinged doors, side by side, are all as wide; null where no two of them stand so. */
export function doorsEqual(studioCtx: StudioContext, design: EditorDesign): boolean | null {
  const doors = doorsAcross(studioCtx, design);
  return doors.length < 2 ? null : alike(leafWidths(studioCtx, design, doors));
}

/** A clear width behind the doors: a bay, or what a loose upright two of the doors meet on leaves of it. */
interface Clear { readonly bay: number; readonly at: number; readonly width: number; /** The uprights at its right side. */ readonly uprights: readonly number[] }
function clearWidths(studioCtx: StudioContext, design: EditorDesign, doors: readonly CabinetDoor[]): Clear[] {
  const floor = interiorFloorOf(studioCtx, design), gap = doorFit(studioCtx, design).reveal, origins = sectionOrigins(studioCtx, design);
  return sectionWidths(studioCtx, design).flatMap((width, bay) => {
    const origin = origins[bay]!;
    const met = design.dividers.flatMap((d, j) => {
      if (d.i !== bay || d.orientation !== 'vertical') return [];
      const x = origin + d.x!, reach = wardrobeDividerThickness(studioCtx, design, d) / 2 + gap + .01;
      return doors.some(o => (Math.abs(o.x0 - x) < reach || Math.abs(o.x1 - x) < reach) && floor + d.y0! < o.y1 && floor + d.y1! > o.y0) ? [{ j, x: d.x! }] : [];
    });
    const ends = [...new Set(met.map(m => m.x))].sort((a, b) => a - b).concat(width);
    return ends.map((x, k) => ({ bay, at: origin + ((ends[k - 1] ?? 0) + x) / 2, width: x - (ends[k - 1] ?? 0), uprights: met.filter(m => m.x === x).map(m => m.j) }));
  });
}

/** Whole millimetres each clear width gives or takes for every leaf to be as wide as the others, the doors hung with these
 * leaf counts. */
function shifts(studioCtx: StudioContext, design: EditorDesign, doors: readonly CabinetDoor[], clear: readonly Clear[], counts: readonly number[]): number[] {
  const gap = doorFit(studioCtx, design).reveal * 10, widths = doors.map(d => wide(d) * 10);
  const leaf = (sum(widths) - sum(counts.map(of => (of - 1) * gap))) / sum(counts);
  const whole = widths.map(Math.round), made = shareMillimetres(sum(whole), counts.map((of, k) => whole[k]! + of * leaf + (of - 1) * gap - widths[k]!));
  const by = clear.map(() => 0);
  doors.forEach((door, k) => {
    // A door over several bays keeps their proportion behind it.
    const behind = clear.flatMap((c, n) => c.at > door.x0 && c.at < door.x1 ? [n] : []), had = behind.map(n => toMm(clear[n]!.width));
    shareMillimetres(sum(had) + made[k]! - whole[k]!, had).forEach((mm, n) => { by[behind[n]!] = mm - had[n]!; });
  });
  return by;
}

/** The design with its bays, and the loose uprights doors meet on, moved by `by`; nothing recut yet. */
function moved(studioCtx: StudioContext, design: EditorDesign, clear: readonly Clear[], by: readonly number[]): EditorDesign {
  const widths = sectionWidths(studioCtx, design), change = (bay: number) => sum(clear.map((c, n) => c.bay === bay ? by[n]! : 0));
  return {
    ...design,
    wt: design.wt.map((weight, i) => i < widths.length ? (toMm(widths[i]!) + change(i)) / 10 : weight),
    dividers: design.dividers.map((d, j) => {
      const own = clear.findIndex(c => c.uprights.includes(j)), area = d.area;
      if (d.orientation !== 'vertical' || !change(d.i) && own < 0) return d;
      const x = own < 0 ? d.x! : cm(d.x! + sum(clear.map((c, n) => c.bay === d.i && n <= own ? by[n]! : 0)) / 10);
      return { ...d, x, ...(area && Math.abs(area.x1 - widths[d.i]!) < ALIKE ? { area: { ...area, x1: cm(area.x1 + change(d.i) / 10) } } : {}) };
    }),
  };
}

/** Every hinged leaf of the piece, as cut. */
const hungLeaves = (studioCtx: StudioContext, design: EditorDesign) => cabinetDoorLeaves(studioCtx, design, sectionWidths(studioCtx, design)).filter(isHinged(studioCtx, design));
const rulesOf = (studioCtx: StudioContext, design: EditorDesign) => createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
const say = (n: number) => String(Math.round(n * 10) / 10);

/** Why what stands in `after` does not take the widths it was given there, where it took those it had in `before`: the
 * first fitting too narrow or too wide for its kind, or bay too narrow; or nothing. */
function widthProblem(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): string | undefined {
  const was = rulesOf(studioCtx, before), now = rulesOf(studioCtx, after), had = was.widths() as number[], widths = now.widths() as number[];
  for (const [bay, width] of widths.entries()) {
    const old = was.computeLayout(bay), lay = now.computeLayout(bay);
    for (const [j, it] of after.secs[bay]!.entries()) {
      const w: number = lay[j]!.w, change = w - old[j]!.w, least: number = now.itemMinW(it), fits = fitting(it.k)?.fits, most = fits && 'maxWidth' in fits ? fits.maxWidth : Infinity;
      if (change < -1e-6 && w < least - .01) return `Equal doors do not fit here: ${itemName(it)} would be ${say(w)} cm wide, and at least ${say(least)} cm is needed.`;
      if (change > 1e-6 && w > most + .01) return `Equal doors do not fit here: ${itemName(it)} would be ${say(w)} cm wide, and at most ${say(most)} cm is allowed.`;
    }
    const least: number = now.bayMinW(bay);
    if (width < had[bay]! - 1e-6 && width < least - .01) return `Equal doors do not fit here: section ${bay + 1} would be ${say(width)} cm wide, and at least ${say(least)} cm is needed.`;
  }
  return undefined;
}
const NO_ROOM = 'Equal doors do not fit here: what stands behind them leaves no room.';

/** `next`, the same piece with its bays or uprights elsewhere, with its boards and fittings recut to them and its rails
 * faced as their new width says; null where something there no longer stands, or a shelf would be cut shorter than one is. */
function recut(studioCtx: StudioContext, was: EditorDesign, next: EditorDesign): Placed | null {
  const made = recutToFaces(studioCtx, was, { ...next }), long = (d: EditorDivider) => d.orientation === 'horizontal' ? d.x1! - d.x0! : Infinity;
  if (!made || made.dividers.some((d, j) => long(d) < Math.min(long(was.dividers[j]!), MIN_CUT_BOARD) - .01)) return null;
  const had = sectionWidths(studioCtx, was), widths = sectionWidths(studioCtx, made);
  const secs = made.secs.map((items, bay) => bay >= widths.length || Math.abs(widths[bay]! - had[bay]!) < 1e-6 ? items : items.map(it => {
    const front = hasTrait(it.k, 'fixedRail') && railFacing(studioCtx, made, it.k, itemWidthIn(it, widths[bay]!));
    return front === !!it.front ? it : { ...it, front };
  }));
  return { wt: made.wt, secs, dividers: made.dividers };
}

/** The doors' settings with these leaf counts: a count the piece comes to by itself is not written, and the settings of
 * leaves that are gone go with them. */
function hungWith(design: EditorDesign, doors: readonly CabinetDoor[], counts: readonly number[], own: readonly number[]): Pick<EditorDesign, 'fronts'> {
  if (counts.every((of, k) => of === own[k])) return {};
  const leaves = { ...design.fronts?.leaves };
  doors.forEach((door, k) => {
    const key = leafKey(door.bay, door.row);
    if (counts[k] === own[k]) return;
    leaves[key] = { ...leaves[key], leaves: counts[k] };
    for (let n = counts[k]!; n < MAX_LEAVES; n++) delete leaves[leafKey(door.bay, door.row, n)];
  });
  return { fronts: { ...design.fronts, leaves } };
}

/**
 * The bays at which every hinged leaf across the piece is as wide as the others, to the millimetre, with what stands in
 * them recut; that they are so already; why they cannot be; or null where no two doors stand side by side. The doors stay
 * joined and laid over the edges as they are. A door whose leaves the piece counts itself is counted again at its new
 * width. Where some doors are pairs and others are not (three bays of 60 cm: the end ones, a little wider than a leaf may
 * be, are pairs), as many leaves on every door is a way too, unless a person set another number or `recount` is false. Of the ways the counts come out,
 * the one that moves the bays least and leaves room for what stands behind is taken. A bay without a door keeps its width.
 */
export function equalDoors(studioCtx: StudioContext, design: EditorDesign, recount = true): EqualDoors | null {
  const doors = doorsAcross(studioCtx, design);
  if (doors.length < 2) return null;
  if (alike(leafWidths(studioCtx, design, doors))) return { equal: true };
  const clear = clearWidths(studioCtx, design, doors), gap = doorFit(studioCtx, design).reveal;
  const countAt = (door: CabinetDoor, width: number) => doorLeafCount(studioCtx, design, { ...door, x1: door.x0 + width });
  /** How wide each door is once the clear widths have moved. */
  const widthsBy = (by: readonly number[]) => doors.map(d => wide(d) + sum(clear.map((c, n) => c.at > d.x0 && c.at < d.x1 ? by[n]! : 0)) / 10);
  const countsBy = (by: readonly number[]) => widthsBy(by).map((width, k) => countAt(doors[k]!, width));
  /** The way for doors hung with `counts`, once the piece counts them so at the widths they give. */
  const settled = (counts: number[]): Way[] => {
    for (let round = 0; round < MAX_LEAVES * 2; round++) {
      const by = shifts(studioCtx, design, doors, clear, counts), next = countsBy(by);
      if (next.every((of, k) => of === counts[k])) return [{ by, counts }];
      counts = next;
    }
    return [];
  };
  /** The way with as many leaves on every door: the fewest that are no wider than a leaf hangs. A door hung with other
   * leaves than its width asks for was given them by the person, and keeps them. */
  const uniform = (): Way[] => {
    for (let of = 1; of <= MAX_LEAVES; of++) {
      const counts = doors.map(() => of), by = shifts(studioCtx, design, doors, clear, counts);
      if (widthsBy(by).every(width => (width - (of - 1) * gap) / of <= DOOR_LIMITS.width + 1e-9))
        return doors.every(d => d.of === of || d.of === autoLeafCount(wide(d), gap)) ? [{ by, counts }] : [];
    }
    return [];
  };
  const travel = ({ by }: Way) => sum(by.map(Math.abs)), mixed = doors.some(d => d.of !== doors[0]!.of);
  const ways = [doors.map(d => d.of), doors.map(d => countAt(d, 0)), doors.map(d => countAt(d, Infinity))].flatMap(settled)
    .concat(recount && mixed ? uniform() : []).sort((a, b) => travel(a) - travel(b));
  /** The piece made so, or why it cannot be. */
  const making = ({ by, counts }: Way): EqualDoors => {
    const next = moved(studioCtx, design, clear, by), problem = widthProblem(studioCtx, design, next);
    if (problem) return { refused: problem };
    const cut = recut(studioCtx, design, next);
    if (!cut) return { refused: NO_ROOM };
    // What stands beside a loose upright has its own width, which only the recut changes.
    const tight = widthProblem(studioCtx, design, { ...design, ...cut });
    if (tight) return { refused: tight };
    const placed = { ...cut, ...hungWith(design, doors, counts, countsBy(by)) };
    const after = { ...design, ...placed }, made = doorsAcross(studioCtx, after), widths = leafWidths(studioCtx, after, made);
    if (made.length !== doors.length || !alike(widths)) return { refused: NO_ROOM };
    const width = sum(widths.map((w, k) => w * made[k]!.of)) / sum(made.map(d => d.of)), hung = hungLeaves(studioCtx, after);
    // A door over or under these may have other leaves than they do: none is made wider than hinges carry.
    const widest = Math.max(...hung.map(wide));
    if (recount && widest > Math.max(DOOR_LIMITS.width, ...hungLeaves(studioCtx, design).map(wide)) + ALIKE)
      return { refused: `Equal doors do not fit here: one would be ${say(widest)} cm wide, and hinges carry at most ${say(DOOR_LIMITS.width)} cm.` };
    const leaves = hung.filter(l => Math.abs(wide(l) - width) <= ALIKE).length;
    return { equal: false, placed, leaves, width };
  };
  let first: EqualDoors | undefined;
  for (const way of ways) {
    const made = making(way);
    if (!('refused' in made)) return made;
    first ??= made;
  }
  return first ?? { refused: NO_ROOM };
}

/**
 * What `after`, the same piece edited, takes for doors that were equal in `before` to be equal again: an edit of the
 * piece's width, its boards or what the doors cover moves an end door by more than a middle one. The boards and fittings
 * behind follow the bays. Null where the doors were not equal, still are with nothing to follow, or cannot be so any more:
 * the edit then leaves the piece as it would any other. The doors keep the leaves the edit left them with.
 */
export function keepDoorsEqual(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): Placed | null {
  if (!doorsEqual(studioCtx, before)) return null;
  const had = sectionWidths(studioCtx, before), widths = sectionWidths(studioCtx, after);
  const same = had.length === widths.length && had.every((w, i) => Math.abs(w - widths[i]!) < 1e-6);
  const placed = same ? after : had.length === widths.length ? recut(studioCtx, before, after) : null;
  if (!placed) return null;
  const base = { ...after, ...placed }, made = equalDoors(studioCtx, base, false);
  if (!made || 'refused' in made) return null;
  return made.equal === false ? made.placed : same ? null : placed;
}

/**
 * A piece the app lays out itself (a preset, a wardrobe planned for what it holds) with its hinged doors equally wide, as a
 * workshop sets it out; as it is where they are equal, none stand side by side, or what stands behind leaves no room.
 * `most`: how far a bay may change (cm), where the bays were set out on purpose and only the doors' overlaps differ.
 */
export function laidOutEqual<D extends EditorDesign>(studioCtx: StudioContext, design: D, most = Infinity): D {
  const made = equalDoors(studioCtx, design);
  if (!made || !('placed' in made)) return design;
  const next = { ...design, ...made.placed }, was = sectionWidths(studioCtx, design);
  return sectionWidths(studioCtx, next).every((w, i) => Math.abs(w - was[i]!) <= most) ? next : design;
}
