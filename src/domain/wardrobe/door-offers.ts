/**
 * What a piece's front offers while its doors are being put on (Fronts, editor/door-mode.ts): the doors each opening would
 * get, the openings hinged doors do not fit and by how much, and the doors a changed size has made too large. An opening is
 * what one door closes, as the "1 per bay" layout plans it (door-plans.ts): a bay, or the part of one a partition or its
 * drawers leave, over all the shelves in it. Reading changes nothing; `putDoors` hangs only the openings it is given.
 */
import type { EditorDesign } from './editor-design';
import type { StudioContext } from '../catalog/studio-context';
import { interiorOf } from '../interior/interior';
import { DOOR_LIMITS, autoLeafCount, cabinetDoors, doorFit, doorJoinAcross, doorSpaces, type DoorArea, type DoorOpening } from './door-layout';
import { doorBuildProblem } from './door-build';
import { coverProblem } from './door-contents';
import { areaOf, chunks, columns, hang, keptDoor } from './door-plans';
import { doorAt, type DoorShapeResult } from './door-shaping';
import { MAX_LEAVES, leafKey, resolveFronts } from './front-styles';
import { slides, slidingProblem } from './sliding-doors';

type Design = EditorDesign;
/** An opening, by its first space (bay.row), with where it is on the front (from the left outer face and the floor, cm). */
interface Opening { readonly key: string; readonly openings: readonly DoorOpening[]; readonly area: DoorArea }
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
export const tooTallForDoors = (height: number): boolean => height > DOOR_LIMITS.height + OVER;

const opening = (design: Design, openings: readonly DoorOpening[]): Opening => {
  const lead = [...openings].sort((a, b) => a.bay - b.bay || a.row - b.row)[0]!;
  return { key: leafKey(lead.bay, lead.row), openings, area: areaOf(design, openings) };
};

export function doorOffers(studioCtx: StudioContext, design: Design, widths: readonly number[]): DoorOffers {
  if (slides(design)) return { offers: [], misfits: [], faults: [] };
  const doors = cabinetDoors(studioCtx, design, widths), { reveal } = doorFit(studioCtx, design), built = interiorOf(studioCtx, design), across = doorJoinAcross(studioCtx, design);
  const { leaves: settings } = resolveFronts(studioCtx, design);
  const open = doors.filter(d => design.doors === 'none' || d.of === 0).flatMap(d => d.openings).filter(o => !coverProblem(studioCtx, design, widths, [o], built));
  const offers: DoorOffer[] = [], misfits: DoorMisfit[] = [], faults: DoorFault[] = [], all = doorSpaces(studioCtx, design, widths).length;
  for (const run of columns(open, across)) {
    const whole = opening(design, run), width = whole.area.x1 - whole.area.x0;
    if (tooWideForDoors(width, reveal)) {
      misfits.push({ ...whole, problem: 'wide', size: width, sliding: run.length === all && !slidingProblem(studioCtx, design) });
      continue;
    }
    const blocks = chunks(studioCtx, design, run);
    offers.push(...blocks.map(b => ({ ...opening(design, b), leaves: autoLeafCount(width, reveal) })));
    for (const o of run.filter(q => !blocks.some(b => b.includes(q)))) {
      const one = opening(design, [o]), height = one.area.y1 - one.area.y0;
      if (tooTallForDoors(height)) misfits.push({ ...one, problem: 'tall', size: height, sliding: all === 1 && !slidingProblem(studioCtx, design) });
    }
  }
  if (design.doors !== 'none') for (const d of doors.filter(q => q.of > 0)) {
    // A flap or a fixed panel is not hung by its side: its own fit rule speaks for it (front-type-fit.ts).
    if ((settings[leafKey(d.bay, d.row)]?.type ?? 'hinged') !== 'hinged') continue;
    const it = opening(design, d.openings), wide = each(it.area.x1 - it.area.x0, d.of, reveal), tall = it.area.y1 - it.area.y0;
    if (wide > DOOR_LIMITS.width + OVER) faults.push({ ...it, problem: 'wide', size: wide, leaves: d.of });
    else if (tooTallForDoors(tall)) faults.push({ ...it, problem: 'tall', size: tall, leaves: d.of });
  }
  return { offers, misfits, faults };
}

/** The doors the openings named `keys` offer hung on them (every opening's without `keys`), every door there is kept as it
 * was hung and every other opening left open; or why they cannot be. */
export function putDoors(studioCtx: StudioContext, design: Design, widths: readonly number[], keys?: readonly string[]): DoorShapeResult {
  const chosen = doorOffers(studioCtx, design, widths).offers.filter(o => !keys || keys.includes(o.key));
  if (!chosen.length) return { reason: keys ? 'There is no space here for a door.' : 'Every space that takes a door has one.' };
  const { leaves } = resolveFronts(studioCtx, design), hung = design.doors === 'none' ? [] : cabinetDoors(studioCtx, design, widths).filter(d => d.of > 0);
  const made = hang(studioCtx, design, widths, [...hung.map(d => keptDoor(leaves, d)), ...chosen.map(o => ({ openings: o.openings }))], chosen[0]!.key + '.0');
  if ('reason' in made) return made;
  const problem = doorBuildProblem(studioCtx, { ...design, doors: made.doors, fronts: made.fronts });
  return problem ? { reason: problem } : made;
}

/** Why the door under `key` cannot hang `count` leaves, in words for the person; nothing when it can. */
export function leafCountProblem(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string, count: number): string | undefined {
  const door = doorAt(studioCtx, design, widths, key);
  if (!door || count < 1 || count >= door.of) return undefined;
  const wide = each(door.x1 - door.x0, count, doorFit(studioCtx, design).reveal);
  if (wide <= DOOR_LIMITS.width + OVER) return undefined;
  return `${count === 1 ? 'One door here would be' : count + ' doors here would each be'} ${Math.round(wide)} cm wide. ${DOOR_LIMITS.width} at most.`;
}
