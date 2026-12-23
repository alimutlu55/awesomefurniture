import type { Fitting } from '../../furniture/domain/boards/joinery';
import { HINGE_ENTRY, hardware } from '../../catalogue/domain/hardware/hardware-registry';
import { FRONT_TYPES, FRONT_TYPE_KEYS, type FrontMotionKind } from '../../furniture/domain/wardrobe/front-types';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import type { DrawerBox } from '../../furniture/domain/boards/drawer-box';
import type { Motion } from './front-motions';

/**
 * A front opens only on its mechanism, as in a workshop: a door swings on hinges screwed to an upright (or, an appliance's
 * door, on the appliance's own fixing kit), a lift-up flap tilts on its lift fitting, a drop-down door falls on the
 * appliance's hinges, a drawer or pull-out slides on its runners, a sliding door glides on its track. A front that would
 * move with none of these set out for it does not move at all: it stays shut in Make, in its animation and in the
 * editor, and the engine reports it as a defect that blocks the piece (make-verify.ts `mechanism`).
 *
 * What moves each kind of motion is read from the front types (front-types.ts `hangs`), never listed here: the hardware
 * that hangs every type of front opening that way, and a set bought whole of the same kind (a laundry basket on its own
 * runners is a runner set).
 */

/** The kind of motion a front's Make motion is. */
export const motionKindOf = (m: Motion): FrontMotionKind =>
  m.kind === 'tilt' ? (m.edge === 'top' ? 'tilt-top' : 'tilt-bottom') : m.kind;

/** The hardware that moves a front opening this way: what hangs every front type with that motion, on the carcass or on
 * an appliance. */
export const MECHANISMS = Object.fromEntries(
  [...new Set(FRONT_TYPE_KEYS.map(k => FRONT_TYPES[k].motion).filter((m): m is FrontMotionKind => !!m))].map(kind => [kind, [...new Set(FRONT_TYPE_KEYS
    .filter(k => FRONT_TYPES[k].motion === kind)
    .flatMap(k => [FRONT_TYPES[k].hangs.board, FRONT_TYPES[k].hangs.appliance])
    .filter((key): key is NonNullable<typeof key> => !!key))]]),
) as unknown as Readonly<Record<FrontMotionKind, readonly string[]>>;

/** Whether `f` is hardware that moves a front opening as `kind`: one of its mechanisms, or a set of the same kind. */
function moves(f: Fitting, kind: FrontMotionKind): boolean {
  const keys = MECHANISMS[kind];
  if (keys.includes(f.kind)) return true;
  const entry = hardware(f.kind);
  return !!entry && entry.unit === 'set' && keys.some(key => hardware(key)?.category === entry.category);
}

/** The fittings that move board `i` as it opens `as`: its hinges that hang from an upright, its lift fitting, its
 * appliance kit, its track, its runners (a drawer's are on its box's sides). Empty: nothing moves it. */
export function frontMechanism(fittings: readonly Fitting[], drawers: readonly DrawerBox[], i: number, as: Motion): number[] {
  const kind = motionKindOf(as), drawer = drawers.find(d => (d.applied ?? d.front) === i);
  const out: number[] = [];
  fittings.forEach((f, k) => {
    const on = f.boards.includes(i) || (!!drawer && !!f.runner?.moving.some(s => drawer.sides.includes(s)));
    if (!on || !moves(f, kind)) return;
    // A hinge screwed to nothing but the door carries nothing: it hangs from the upright its plate is on.
    if (f.kind === HINGE_ENTRY.key && f.boards.length < 2) return;
    out.push(k);
  });
  return out;
}

/** A front of the piece meant to open, and whether anything moves it. */
export interface StuckFront { readonly board: number; readonly kind: FrontMotionKind }

/**
 * Each board's motion as the piece opens, keeping only fronts their mechanism moves: a front with none stays shut, and
 * so does what travels with it (a drawer's box). Returns the motions and the fronts that would open but have nothing to
 * open on.
 */
export function workingMotions(boards: readonly Board[], motions: readonly (Motion | null)[], fittings: readonly Fitting[], drawers: readonly DrawerBox[]) {
  const out = [...motions], stuck: StuckFront[] = [];
  boards.forEach((b, i) => {
    const m = motions[i];
    if (!m || (b.stock !== 'door' && b.stock !== 'front')) return;
    if (frontMechanism(fittings, drawers, i, m).length) return;
    stuck.push({ board: i, kind: motionKindOf(m) });
    out[i] = null;
    const drawer = drawers.find(d => (d.applied ?? d.front) === i);
    if (drawer) for (const k of [drawer.front, ...drawer.sides, drawer.back, drawer.bottom]) out[k] = null;
  });
  // A sliding leaf is several boards (an aluminium frame and its infill): one that is stuck keeps the others shut.
  for (const s of stuck) if (motions[s.board]?.kind === 'glide') motions.forEach((m, k) => { if (m === motions[s.board]) out[k] = null; });
  return { motions: out, stuck };
}
