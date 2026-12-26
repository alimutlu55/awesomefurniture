/**
 * What a piece's front offers while its doors are being put on (Fronts, editor/door-mode.ts): the doors each opening would
 * get, the openings hinged doors do not fit and by how much, and the doors a changed size has made too large. An opening is
 * what one door closes, as the "1 per bay" layout plans it (door-plans.ts): a bay, or the part of one a partition or its
 * drawers leave, over all the shelves in it. Reading changes nothing; `putDoors` hangs only the openings it is given.
 */
import { MAX_LEAVES } from '../../design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { interiorOf } from '../../furniture/domain/interior/interior';
import { cabinetDoors, doorJoinAcross, doorSpaces, type DoorOpening } from '../../furniture/domain/wardrobe/door-layout';
import { DOOR_LIMITS, autoLeafCount, type DoorArea } from '../../furniture/domain/wardrobe/door-leaf';
import { doorFit } from '../../furniture/domain/wardrobe/door-fit';
import { doorBuildProblem } from './door-build';
import { partedAtShelves, partsAtShelf, planOnShelves, tooTallForDoors } from './door-shelves';
import { coverProblem } from '../../furniture/domain/wardrobe/door-contents';
import { areaOf, chunks, columns, hang, keptDoor, topOver, type TopEdge } from './door-plans';
import { addDoor, doorAt, type DoorShapeResult } from '../../furniture/domain/wardrobe/door-shaping';
import { leafKey, resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import { slides, slidingProblem } from '../../furniture/domain/wardrobe/sliding-doors';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';

type Design = EditorDesign;
/** An opening, by its first space (bay.row), with where it is on the front (from the left outer face and the floor, cm) and
 * its upper edge, which follows the piece's top. */
interface Opening { readonly key: string; readonly openings: readonly DoorOpening[]; readonly area: DoorArea; readonly top: TopEdge }
/** An open space and the leaves its doors would have. */
export interface DoorOffer extends Opening { readonly leaves: number }
/** An open space hinged doors do not fit: what it is too much of, its size, and whether sliding doors would close it. */
export interface DoorMisfit extends Opening { readonly problem: 'wide' | 'tall'; readonly size: number; readonly sliding: boolean }
/** A door as hung that has become too large to hang true: each leaf's width, or its height. */
export interface DoorFault extends Opening { readonly problem: 'wide' | 'tall'; readonly size: number; readonly leaves: number }
export interface DoorOffers { readonly offers: readonly DoorOffer[]; readonly misfits: readonly DoorMisfit[]; readonly faults: readonly DoorFault[] }

const OVER = 1e-9;
/** How wide each of `leaves` equal leaves across `width` is, a reveal apart. */
const each = (width: number, leaves: number, reveal: number) => (width - (leaves - 1) * reveal) / leaves;
/** Whether an opening this wide is more than its widest pair closes. */
export const tooWideForDoors = (width: number, reveal: number): boolean => each(width, MAX_LEAVES, reveal) > DOOR_LIMITS.width + OVER;

/** Whether one leaf over an opening a pair closes is left to the design check: on a cabinet of a run, the row round the corner
 * may stand in front of part of it, and only the room says how wide its door is then (corner-widths.ts). */
const mayTurnCorner = (design: Design, width: number, leaves: number, reveal: number) => leaves === 1 && standsInRuns(design) && !tooWideForDoors(width, reveal);

/** What a hinged door as hung is too much of to hang true: each leaf's width, or its height; nothing when it hangs true. */
export function doorFault(studioCtx: StudioContext, design: Design, door: { readonly openings: readonly DoorOpening[]; readonly of: number }): Pick<DoorFault, 'problem' | 'size'> | undefined {
  if (door.of < 1) return undefined;
  const area = areaOf(studioCtx, design, door.openings), { reveal } = doorFit(studioCtx, design), width = area.x1 - area.x0, wide = each(width, door.of, reveal), tall = area.y1 - area.y0;
  return wide > DOOR_LIMITS.width + OVER && !mayTurnCorner(design, width, door.of, reveal) ? { problem: 'wide', size: wide } : tooTallForDoors(tall) ? { problem: 'tall', size: tall } : undefined;
}

const opening = (studioCtx: StudioContext, design: Design, openings: readonly DoorOpening[]): Opening => {
  const lead = [...openings].sort((a, b) => a.bay - b.bay || a.row - b.row)[0]!;
  const area = areaOf(studioCtx, design, openings);
  return { key: leafKey(lead.bay, lead.row), openings, area, top: topOver(studioCtx, design, area) };
};

/** What the piece's front offers. A space too tall for one door with a shelf in it that two can meet at is two (door-shelves.ts). */
export function doorOffers(studioCtx: StudioContext, piece: Design, widths: readonly number[]): DoorOffers {
  if (slides(piece)) return { offers: [], misfits: [], faults: [] };
  const { design } = partedAtShelves(studioCtx, piece, widths);
  const doors = cabinetDoors(studioCtx, design, widths), { reveal } = doorFit(studioCtx, design), built = interiorOf(studioCtx, design), across = doorJoinAcross(studioCtx, design);
  const { leaves: settings } = resolveFronts(studioCtx, design);
  const open = doors.filter(d => design.doors === 'none' || d.of === 0).flatMap(d => d.openings).filter(o => !coverProblem(studioCtx, design, widths, [o], built));
  const offers: DoorOffer[] = [], misfits: DoorMisfit[] = [], faults: DoorFault[] = [], all = doorSpaces(studioCtx, design, widths).length;
  for (const run of columns(open, across)) {
    const whole = opening(studioCtx, design, run), width = whole.area.x1 - whole.area.x0;
    if (tooWideForDoors(width, reveal)) {
      misfits.push({ ...whole, problem: 'wide', size: width, sliding: run.length === all && !slidingProblem(studioCtx, design) });
      continue;
    }
    const blocks = chunks(studioCtx, design, run);
    offers.push(...blocks.map(b => ({ ...opening(studioCtx, design, b), leaves: autoLeafCount(width, reveal) })));
    for (const o of run.filter(q => !blocks.some(b => b.includes(q)))) {
      const one = opening(studioCtx, design, [o]), height = one.area.y1 - one.area.y0;
      if (tooTallForDoors(height)) misfits.push({ ...one, problem: 'tall', size: height, sliding: all === 1 && !slidingProblem(studioCtx, design) });
    }
  }
  if (design.doors !== 'none') for (const d of doors.filter(q => q.of > 0)) {
    // A flap or a fixed panel is not hung by its side: its own fit rule speaks for it (front-type-fit.ts).
    if ((settings[leafKey(d.bay, d.row)]?.type ?? 'hinged') !== 'hinged') continue;
    const fault = doorFault(studioCtx, design, d);
    if (fault) faults.push({ ...opening(studioCtx, design, d.openings), ...fault, leaves: d.of });
  }
  return { offers, misfits, faults };
}

/** The doors the openings named `keys` offer hung on them (every opening's without `keys`), every door there is kept as it
 * was hung and every other opening left open; or why they cannot be. `kind`: hinged or glass, on a piece without doors. */
export function putDoors(studioCtx: StudioContext, design: Design, widths: readonly number[], keys?: readonly string[], kind?: 'hinged' | 'glass'): DoorShapeResult {
  return planOnShelves(studioCtx, design, widths, piece => putOn(studioCtx, piece, widths, keys, kind));
}
function putOn(studioCtx: StudioContext, design: Design, widths: readonly number[], keys?: readonly string[], kind?: 'hinged' | 'glass'): DoorShapeResult {
  const chosen = doorOffers(studioCtx, design, widths).offers.filter(o => !keys || keys.includes(o.key));
  if (!chosen.length) return { reason: keys ? 'There is no space here for a door.' : 'Every space that takes a door has one.' };
  const { leaves } = resolveFronts(studioCtx, design), hung = design.doors === 'none' ? [] : cabinetDoors(studioCtx, design, widths).filter(d => d.of > 0);
  const shaped = hang(studioCtx, design, widths, [...hung.map(d => keptDoor(leaves, d)), ...chosen.map(o => ({ openings: o.openings }))], chosen[0]!.key + '.0');
  if ('reason' in shaped) return shaped;
  const made = design.doors === 'none' && kind ? { ...shaped, doors: kind } : shaped;
  const problem = doorBuildProblem(studioCtx, { ...design, doors: made.doors, fronts: made.fronts });
  return problem ? { reason: problem } : made;
}

/** A door on the open space `key` names, or the two that meet at a shelf in it where it is too tall for one. */
export function doorOn(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): DoorShapeResult {
  const space = doorSpaces(studioCtx, design, widths).find(o => leafKey(o.bay, o.row) === key);
  if (!space || !partsAtShelf(studioCtx, design, widths, space)) return addDoor(studioCtx, design, widths, key);
  const parts = doorOffers(studioCtx, design, widths).offers.filter(o => o.openings.some(q => q.bay === space.bay && q.x0 >= space.x0 - .05 && q.x1 <= space.x1 + .05 && q.y0 >= space.y0 - .05 && q.y0 < space.y1));
  return parts.length ? putDoors(studioCtx, design, widths, parts.map(o => o.key)) : addDoor(studioCtx, design, widths, key);
}

/** Why `count` leaves do not close an opening this wide (cm): each would be wider than a door hangs true. */
export function leafWidthProblem(studioCtx: StudioContext, design: Design, width: number, count: number): string | undefined {
  const { reveal } = doorFit(studioCtx, design), wide = each(width, count, reveal);
  if (wide <= DOOR_LIMITS.width + OVER || mayTurnCorner(design, width, count, reveal)) return undefined;
  // Whole centimetres, unless they would read as no wider than a door may be.
  const told = Math.round(wide) > DOOR_LIMITS.width ? Math.round(wide) : Math.round(wide * 10) / 10;
  return `${count === 1 ? 'One door here would be' : count + ' doors here would each be'} ${told} cm wide. ${DOOR_LIMITS.width} at most.`;
}
/** Why the door under `key` cannot hang `count` leaves, in words for the person; nothing when it can. */
export function leafCountProblem(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string, count: number): string | undefined {
  const door = doorAt(studioCtx, design, widths, key);
  return !door || count < 1 || count >= door.of ? undefined : leafWidthProblem(studioCtx, design, door.x1 - door.x0, count);
}
